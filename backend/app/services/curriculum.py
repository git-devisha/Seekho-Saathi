"""Curriculum read side: lessons live in the `lessons` table (seeded from JSON)."""
import hashlib
import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models
from ..errors import NotFound

SUBJECT_TITLES = {
    "english": {"en": "English", "hi": "अंग्रेज़ी", "kn": "ಇಂಗ್ಲಿಷ್"},
    "hindi": {"en": "Hindi", "hi": "हिंदी", "kn": "ಹಿಂದಿ"},
    "kannada": {"en": "Kannada", "hi": "कन्नड़", "kn": "ಕನ್ನಡ"},
    "math": {"en": "Mathematics", "hi": "गणित", "kn": "ಗಣಿತ"},
    "evs": {"en": "Science / EVS", "hi": "विज्ञान / पर्यावरण", "kn": "ವಿಜ್ಞಾನ / ಪರಿಸರ"},
    "social": {"en": "Social Studies", "hi": "सामाजिक अध्ययन", "kn": "ಸಮಾಜ ವಿಜ್ಞಾನ"},
}
SUBJECT_ORDER = list(SUBJECT_TITLES)


def localize(row: models.Lesson, language: str) -> dict:
    """Lesson dict in `language`, falling back to English when untranslated."""
    tr = row.data["translations"]
    fallback = language not in tr
    t = tr["en"] if fallback else tr[language]
    return {
        "id": row.id,
        "class_level": row.class_level,
        "subject": row.subject,
        "topic_key": row.topic_key,
        "title": t["title"],
        "language": "en" if fallback else language,
        "fallback_language": fallback,
        "objectives": t["objectives"],
        "concepts": t["concepts"],
        "explanation": t["explanation"],
        "examples": t["examples"],
        "activities": t["activities"],
        "revision": t.get("revision", []),
        "questions": t["questions"],
        "source": row.data["source"],
        "teaches_language": row.teaches_language,
    }


SUMMARY_KEYS = ("id", "class_level", "subject", "topic_key", "title", "language", "fallback_language")


def summary(row: models.Lesson, language: str) -> dict:
    full = localize(row, language)
    return {k: full[k] for k in SUMMARY_KEYS}


def lesson_rows(db: Session, class_level: int | None = None, subject: str | None = None) -> list[models.Lesson]:
    """Lessons in teaching order (class, subject, position in the source file)."""
    q = select(models.Lesson)
    if class_level is not None:
        q = q.where(models.Lesson.class_level == class_level)
    if subject is not None:
        q = q.where(models.Lesson.subject == subject)
    return sorted(db.scalars(q), key=lambda r: (
        r.class_level, SUBJECT_ORDER.index(r.subject), r.data.get("order", 0), r.id))


def get_row(db: Session, lesson_id: str) -> models.Lesson:
    row = db.get(models.Lesson, lesson_id)
    if row is None:
        raise NotFound("lesson not found")
    return row


def get_lesson(db: Session, lesson_id: str, language: str) -> dict:
    return localize(get_row(db, lesson_id), language)


def title(db: Session, lesson_id: str, language: str) -> str:
    row = db.get(models.Lesson, lesson_id)
    return localize(row, language)["title"] if row else lesson_id


def subjects(db: Session, class_level: int, language: str) -> list[dict]:
    counts: dict[str, int] = {}
    for row in lesson_rows(db, class_level):
        counts[row.subject] = counts.get(row.subject, 0) + 1
    return [
        {"subject": s, "title": SUBJECT_TITLES[s][language], "lesson_count": counts[s]}
        for s in SUBJECT_ORDER if s in counts
    ]


def bundle(db: Session, class_level: int, language: str) -> dict:
    lessons = [localize(r, language) for r in lesson_rows(db, class_level)]
    blob = json.dumps(lessons, sort_keys=True, ensure_ascii=False).encode()
    return {"version": hashlib.sha256(blob).hexdigest()[:16], "lessons": lessons}


def find_question(lesson: dict, question_id: str) -> dict:
    for q in lesson["questions"]:
        if q["id"] == question_id:
            return q
    raise NotFound("question not found")
