"""Pseudonymous student profiles authenticated by a per-device token."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models
from ..errors import Conflict, Forbidden, NotFound
from . import auth, curriculum, progress
from .recommendations import student_assignments


def authenticate(db: Session, student_id: str, token: str | None) -> models.Student:
    student = db.get(models.Student, student_id)
    if student is None:
        raise NotFound("student not found")
    if not auth.token_matches(token, student.device_token_hash):
        raise Forbidden("device token does not match this student")
    return student


def classroom_by_code(db: Session, code: str) -> models.Classroom:
    room = db.scalar(select(models.Classroom).where(func.upper(models.Classroom.join_code) == code.strip().upper()))
    if room is None:
        raise NotFound("classroom code not found", code="invalid_classroom_code")
    return room


def create(db: Session, data, token: str | None) -> tuple[models.Student, str, bool]:
    """Returns (student, device_token, created)."""
    existing = db.get(models.Student, data.id)
    if existing is not None:
        if not auth.token_matches(token, existing.device_token_hash):
            raise Conflict("student already exists")
        return update(db, existing, data.model_dump(exclude={"id"})), token, False
    classroom_id = classroom_by_code(db, data.classroom_code).id if data.classroom_code else None
    token = auth.new_device_token()
    student = models.Student(
        id=data.id.lower(), display_name=data.display_name, avatar=data.avatar, class_level=data.class_level,
        language=data.language, classroom_id=classroom_id, device_token_hash=auth.hash_token(token))
    db.add(student)
    db.commit()
    return student, token, True


def update(db: Session, student: models.Student, changes: dict) -> models.Student:
    code = changes.pop("classroom_code", None)
    if code:
        student.classroom_id = classroom_by_code(db, code).id
    elif code == "":
        student.classroom_id = None  # leave classroom
    for k in ("display_name", "avatar", "class_level", "language"):
        if changes.get(k) is not None:
            setattr(student, k, changes[k].strip() if k == "display_name" else changes[k])
    db.commit()
    return student


def delete(db: Session, student: models.Student) -> None:
    progress.delete_student_data(db, student.id)
    db.execute(models.GroupMember.__table__.delete().where(models.GroupMember.student_id == student.id))
    db.delete(student)
    db.commit()


def assignments(db: Session, student: models.Student) -> list[dict]:
    done = {p.lesson_id for p in progress.lesson_progress(db, student.id) if p.status == "completed"}
    out = []
    for a in student_assignments(db, student):
        row = db.get(models.Lesson, a.lesson_id)
        if row:
            out.append({"id": a.id, "lesson_id": a.lesson_id, "title": curriculum.localize(row, student.language)["title"],
                        "subject": row.subject, "due_date": a.due_date, "completed": a.lesson_id in done})
    return out
