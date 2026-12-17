"""What should a student do next — from their real events + teacher assignments."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models
from . import curriculum

REVIEW_BELOW = 0.6
REASONS = {
    "assigned": {"en": "Your teacher gave you this.", "hi": "यह तुम्हारे शिक्षक ने दिया है।", "kn": "ಇದನ್ನು ನಿನ್ನ ಶಿಕ್ಷಕರು ಕೊಟ್ಟಿದ್ದಾರೆ."},
    "review_gap": {"en": "Let us practise this once more.", "hi": "चलो इसे एक बार और अभ्यास करें।", "kn": "ಇದನ್ನು ಇನ್ನೊಮ್ಮೆ ಅಭ್ಯಾಸ ಮಾಡೋಣ."},
    "continue": {"en": "You started this. Let us finish it!", "hi": "तुमने यह शुरू किया था। चलो पूरा करें!", "kn": "ನೀನು ಇದನ್ನು ಶುರು ಮಾಡಿದ್ದೆ. ಮುಗಿಸೋಣ!"},
    "next_topic": {"en": "Ready for something new?", "hi": "कुछ नया सीखने के लिए तैयार?", "kn": "ಹೊಸದನ್ನು ಕಲಿಯಲು ಸಿದ್ಧವೇ?"},
}


def student_assignments(db: Session, student: models.Student) -> list[models.Assignment]:
    if student.classroom_id is None:
        return []
    member_of = set(db.scalars(select(models.GroupMember.group_id).where(models.GroupMember.student_id == student.id)))
    rows = db.scalars(select(models.Assignment).where(models.Assignment.classroom_id == student.classroom_id)
                      .order_by(models.Assignment.due_date, models.Assignment.id))
    return [a for a in rows if a.group_id is None or a.group_id in member_of]


def for_student(db: Session, student: models.Student, subject: str | None = None, limit: int = 3) -> list[dict]:
    lang = student.language
    progress = {p.lesson_id: p for p in db.scalars(
        select(models.LessonProgress).where(models.LessonProgress.student_id == student.id))}
    lessons = curriculum.lesson_rows(db, student.class_level, subject)
    by_id = {r.id: r for r in lessons}
    picks: list[tuple[str, str]] = []

    for a in student_assignments(db, student):
        p = progress.get(a.lesson_id)
        if (not p or p.status != "completed") and (subject is None or a.lesson_id in by_id):
            picks.append((a.lesson_id, "assigned"))
    weak = sorted((p for p in progress.values() if p.answered >= 2 and p.mastery < REVIEW_BELOW),
                  key=lambda p: p.mastery)
    picks += [(p.lesson_id, "review_gap") for p in weak if subject is None or p.lesson_id in by_id]
    picks += [(lid, "continue") for lid, p in progress.items()
              if p.status == "in_progress" and (subject is None or lid in by_id)]
    nxt = next((r.id for r in lessons if r.id not in progress), None)
    if nxt:
        picks.append((nxt, "next_topic"))

    out, seen = [], set()
    for lesson_id, code in picks:
        if lesson_id in seen:
            continue
        seen.add(lesson_id)
        out.append({"lesson_id": lesson_id, "title": curriculum.title(db, lesson_id, lang),
                    "reason_code": code, "reason": REASONS[code][lang]})
        if len(out) >= limit:
            break
    return out
