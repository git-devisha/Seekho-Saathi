"""python -m app.seed — upsert curriculum JSON into `lessons`, optional demo teacher + classroom.
Never creates learning events: analytics stay empty until real children use the app."""
import logging
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .config import get_settings
from .curriculum.loader import DATA_DIR, load_all
from .services import auth, retrieval

log = logging.getLogger("seekho.seed")
DEMO_CLASS_NAME, DEMO_JOIN_CODE = "Class 3 (Demo)", "DEMO3K"


def seed_lessons(db: Session, data_dir: Path = DATA_DIR) -> int:
    lessons = load_all(data_dir)
    for order, lf in enumerate(lessons):
        data = lf.model_dump(mode="json", exclude_none=True)
        data["order"] = order
        row = db.get(models.Lesson, lf.id) or models.Lesson(id=lf.id)
        row.class_level, row.subject, row.topic_key = lf.class_level, lf.subject, lf.topic_key
        row.teaches_language, row.data = lf.teaches_language, data
        db.add(row)
    db.commit()
    retrieval.invalidate()
    return len(lessons)


def seed_demo(db: Session) -> str | None:
    s = get_settings()
    if not (s.demo_teacher_email and s.demo_teacher_password):
        return None
    email = s.demo_teacher_email.strip().lower()
    teacher = db.scalar(select(models.Teacher).where(models.Teacher.email == email))
    if teacher is None:
        teacher = models.Teacher(name="Demo Teacher", email=email, is_demo=True,
                                 password_hash=auth.hash_password(s.demo_teacher_password))
        db.add(teacher)
        db.flush()
    elif not auth.verify_password(s.demo_teacher_password, teacher.password_hash):
        teacher.password_hash = auth.hash_password(s.demo_teacher_password)
    room = db.scalar(select(models.Classroom).where(models.Classroom.join_code == DEMO_JOIN_CODE))
    if room is None:
        db.add(models.Classroom(teacher_id=teacher.id, name=DEMO_CLASS_NAME, class_level=3,
                                join_code=DEMO_JOIN_CODE, is_demo=True))
    db.commit()
    return email


def main() -> None:
    from .db import SessionLocal

    with SessionLocal() as db:
        n = seed_lessons(db)
        demo = seed_demo(db)
    print(f"seeded {n} lessons" + (f"; demo teacher {demo}, classroom {DEMO_JOIN_CODE}" if demo else
                                    "; no demo teacher (set DEMO_TEACHER_EMAIL/DEMO_TEACHER_PASSWORD)"))


if __name__ == "__main__":
    main()
