"""Classroom analytics computed only from recorded learning events."""
from collections import Counter, defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models
from . import curriculum

GAP_MIN_ATTEMPTS = 2
GAP_BELOW = 0.6
HELP_BELOW = 0.5
HELP_MIN_ANSWERED = 3


def student_summary(progress: list[models.LessonProgress]) -> dict:
    answered = [p for p in progress if p.answered]
    return {
        "mastery": round(sum(p.mastery for p in answered) / len(answered), 3) if answered else 0.0,
        "answered": sum(p.answered for p in progress),
        "lessons_completed": sum(p.status == "completed" for p in progress),
        "last_activity": max((p.last_activity for p in progress if p.last_activity), default=None),
    }


def classroom(db: Session, classroom_id: int) -> dict:
    students = list(db.scalars(select(models.Student).where(models.Student.classroom_id == classroom_id)))
    ids = [s.id for s in students]
    events = list(db.scalars(select(models.LearningEvent).where(models.LearningEvent.student_id.in_(ids)))) if ids else []
    empty = {"has_data": False, "subjects": [], "gaps": [], "misconceptions": [],
             "students_needing_help": [], "recommendations": []}
    if not events:
        return empty

    progress = list(db.scalars(select(models.LessonProgress).where(models.LessonProgress.student_id.in_(ids))))
    lessons = {r.id: r for r in db.scalars(select(models.Lesson).where(
        models.Lesson.id.in_({p.lesson_id for p in progress} | {e.lesson_id for e in events if e.lesson_id})))}

    subj: dict[str, list] = defaultdict(list)
    for p in progress:
        if p.answered and p.lesson_id in lessons:
            subj[lessons[p.lesson_id].subject].append(p)
    subjects = [{"subject": s, "avg_mastery": round(sum(p.mastery for p in ps) / len(ps), 3),
                 "answered": sum(p.answered for p in ps)} for s, ps in subj.items()]

    per_q: dict[tuple, list[bool]] = defaultdict(list)
    for e in events:
        if e.type == "quiz_answer" and e.correct is not None and e.lesson_id in lessons:
            per_q[(e.lesson_id, e.question_id)].append(e.correct)
    gaps = []
    for (lid, qid), results in per_q.items():
        rate = sum(results) / len(results)
        if len(results) >= GAP_MIN_ATTEMPTS and rate < GAP_BELOW:
            lesson = curriculum.localize(lessons[lid], "en")
            q = next((q for q in lesson["questions"] if q["id"] == qid), None)
            gaps.append({"lesson_id": lid, "question_id": qid, "prompt": q["prompt"] if q else qid,
                         "attempts": len(results), "correct_rate": round(rate, 3)})
    gaps.sort(key=lambda g: (g["correct_rate"], -g["attempts"]))

    mis = Counter(e.misconception for e in events if e.misconception)
    by_student: dict[str, list] = defaultdict(list)
    for p in progress:
        by_student[p.student_id].append(p)
    needing = []
    for s in students:
        summ = student_summary(by_student.get(s.id, []))
        if summ["answered"] >= HELP_MIN_ANSWERED and summ["mastery"] < HELP_BELOW:
            needing.append({"id": s.id, "display_name": s.display_name, "mastery": summ["mastery"]})
    needing.sort(key=lambda x: x["mastery"])

    recs, seen = [], set()
    for g in gaps:
        if g["lesson_id"] not in seen:
            seen.add(g["lesson_id"])
            title = curriculum.localize(lessons[g["lesson_id"]], "en")["title"]
            recs.append({"lesson_id": g["lesson_id"], "title": title,
                         "reason": f"Only {round(g['correct_rate'] * 100)}% correct on a question here — revisit with the class."})
    return {"has_data": True, "subjects": subjects, "gaps": gaps[:10],
            "misconceptions": [{"label": k, "count": v} for k, v in mis.most_common(10)],
            "students_needing_help": needing, "recommendations": recs[:3]}
