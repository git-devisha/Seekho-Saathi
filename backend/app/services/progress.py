"""Learning events in, derived lesson_progress out. Progress is always recomputable from events."""
import uuid
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import models
from . import curriculum
from .evaluation import check

RECENCY_DECAY = 0.85  # weight of an answer drops by this factor per newer answer
COMPLETE_SHARE = 0.8


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def mastery(results: list[bool]) -> float:
    """Recency-weighted share correct; `results` oldest -> newest."""
    if not results:
        return 0.0
    weights = [RECENCY_DECAY ** (len(results) - 1 - i) for i in range(len(results))]
    return round(sum(w for w, ok in zip(weights, results) if ok) / sum(weights), 3)


def _grade(lesson_row: models.Lesson, question_id: str, answer: str) -> tuple[bool, str | None] | None:
    """Grade against every translation; None if the question doesn't exist."""
    found, misconception = False, None
    for t in lesson_row.data["translations"].values():
        q = next((q for q in t["questions"] if q["id"] == question_id), None)
        if q is None:
            continue
        found = True
        ok, m = check(q, answer)
        if ok:
            return True, None
        misconception = misconception or (m and m["label"])
    return (False, misconception) if found else None


def recompute(db: Session, student_id: str, lesson_id: str) -> models.LessonProgress | None:
    row = db.get(models.Lesson, lesson_id)
    if row is None:
        return None
    events = list(db.scalars(
        select(models.LearningEvent)
        .where(models.LearningEvent.student_id == student_id, models.LearningEvent.lesson_id == lesson_id)
        .order_by(models.LearningEvent.occurred_at, models.LearningEvent.id)
    ))
    prog = db.scalar(select(models.LessonProgress).where(
        models.LessonProgress.student_id == student_id, models.LessonProgress.lesson_id == lesson_id))
    if not events:
        if prog:
            db.delete(prog)
        return None
    if prog is None:
        prog = models.LessonProgress(student_id=student_id, lesson_id=lesson_id)
        db.add(prog)

    answers = [e for e in events if e.type == "quiz_answer" and e.correct is not None]
    correct_qids = {e.question_id for e in answers if e.correct}
    total_q = len(row.data["translations"]["en"]["questions"])
    completed = any(e.type == "lesson_completed" for e in events) or (
        total_q > 0 and len(correct_qids) / total_q >= COMPLETE_SHARE)

    prog.attempts = max(1, sum(e.type == "lesson_started" for e in events))
    prog.answered = len(answers)
    prog.correct = sum(1 for e in answers if e.correct)
    prog.mastery = mastery([bool(e.correct) for e in answers])
    prog.status = "completed" if completed else "in_progress"
    prog.last_activity = max(_aware(e.occurred_at) for e in events)
    return prog


def ingest(db: Session, student_id: str, events: list) -> dict:
    """Store a batch of client events idempotently and recompute affected progress."""
    accepted, duplicates, rejected = [], [], []
    ids = [e.event_id for e in events]
    existing = set(db.scalars(select(models.LearningEvent.event_id).where(models.LearningEvent.event_id.in_(ids))))
    touched: set[str] = set()
    for e in events:
        if e.event_id in existing:
            duplicates.append(e.event_id)
            continue
        lesson = db.get(models.Lesson, e.lesson_id) if e.lesson_id else None
        if e.lesson_id and lesson is None:
            rejected.append({"event_id": e.event_id, "reason": "unknown_lesson"})
            continue
        if e.type in ("lesson_started", "lesson_completed", "quiz_answer") and lesson is None:
            rejected.append({"event_id": e.event_id, "reason": "lesson_id_required"})
            continue
        correct, misconception, answer = e.correct, None, None
        if e.type == "quiz_answer":
            if not e.question_id:
                rejected.append({"event_id": e.event_id, "reason": "question_id_required"})
                continue
            if e.answer is not None:
                graded = _grade(lesson, e.question_id, e.answer)
                if graded is None:
                    rejected.append({"event_id": e.event_id, "reason": "unknown_question"})
                    continue
                correct, misconception = graded
                answer = e.answer  # short quiz answers only; free tutor text is never stored
            if correct is None:
                rejected.append({"event_id": e.event_id, "reason": "answer_or_correct_required"})
                continue
        db.add(models.LearningEvent(
            event_id=e.event_id, student_id=student_id, type=e.type, lesson_id=e.lesson_id,
            question_id=e.question_id if e.type == "quiz_answer" else None, answer=answer,
            correct=correct if e.type == "quiz_answer" else None, misconception=misconception,
            occurred_at=_aware(e.occurred_at),
        ))
        existing.add(e.event_id)
        accepted.append(e.event_id)
        if e.lesson_id:
            touched.add(e.lesson_id)
    db.flush()
    for lesson_id in touched:
        recompute(db, student_id, lesson_id)
    db.commit()
    return {"accepted": accepted, "duplicates": duplicates, "rejected": rejected}


def record(db: Session, student_id: str, type_: str, lesson_id: str | None = None,
           question_id: str | None = None, answer: str | None = None, correct: bool | None = None,
           misconception: str | None = None) -> None:
    """Server-side event (tutor turns, tutor quiz answers)."""
    db.add(models.LearningEvent(
        event_id=str(uuid.uuid4()), student_id=student_id, type=type_, lesson_id=lesson_id,
        question_id=question_id, answer=answer, correct=correct, misconception=misconception,
        occurred_at=datetime.now(timezone.utc),
    ))
    db.flush()
    if lesson_id:
        recompute(db, student_id, lesson_id)
    db.commit()


def lesson_progress(db: Session, student_id: str) -> list[models.LessonProgress]:
    return list(db.scalars(select(models.LessonProgress).where(models.LessonProgress.student_id == student_id)))


def recent_answers(db: Session, student_id: str, limit: int = 20) -> list[models.LearningEvent]:
    return list(db.scalars(
        select(models.LearningEvent)
        .where(models.LearningEvent.student_id == student_id, models.LearningEvent.type == "quiz_answer")
        .order_by(models.LearningEvent.occurred_at.desc(), models.LearningEvent.id.desc()).limit(limit)
    ))


def progress_report(db: Session, student: models.Student) -> dict:
    from .recommendations import for_student  # avoid import cycle

    lang = student.language
    rows = {p.lesson_id: p for p in lesson_progress(db, student.id)}
    lessons, by_subject = [], {}
    class_rows = curriculum.lesson_rows(db, student.class_level)
    other = [db.get(models.Lesson, lid) for lid in rows if lid not in {r.id for r in class_rows}]
    for lr in class_rows + [r for r in other if r]:
        p = rows.get(lr.id)
        item = {
            "lesson_id": lr.id, "title": curriculum.localize(lr, lang)["title"], "subject": lr.subject,
            "status": p.status if p else "not_started", "attempts": p.attempts if p else 0,
            "correct": p.correct if p else 0, "answered": p.answered if p else 0,
            "mastery": p.mastery if p else 0.0, "last_activity": p.last_activity if p else None,
        }
        lessons.append(item)
        by_subject.setdefault(lr.subject, []).append(item)
    subjects = []
    for subj, items in by_subject.items():
        answered = [i["mastery"] for i in items if i["answered"]]
        subjects.append({
            "subject": subj,
            "mastery": round(sum(answered) / len(answered), 3) if answered else 0.0,
            "lessons_completed": sum(i["status"] == "completed" for i in items),
        })
    return {"lessons": lessons, "subjects": subjects, "recommendations": for_student(db, student)}


def delete_student_data(db: Session, student_id: str) -> None:
    db.execute(delete(models.LessonProgress).where(models.LessonProgress.student_id == student_id))
    db.execute(delete(models.LearningEvent).where(models.LearningEvent.student_id == student_id))
