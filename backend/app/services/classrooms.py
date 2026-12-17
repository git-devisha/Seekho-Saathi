"""Teacher-side classroom, group and assignment management. Every lookup is scoped to the teacher."""
import secrets

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models
from ..errors import AppError, Conflict, NotFound
from . import analytics, auth, curriculum

_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I confusion


def register(db: Session, name: str, email: str, password: str) -> models.Teacher:
    email = email.strip().lower()
    if db.scalar(select(models.Teacher).where(models.Teacher.email == email)):
        raise Conflict("email already registered")
    t = models.Teacher(name=name.strip(), email=email, password_hash=auth.hash_password(password))
    db.add(t)
    db.commit()
    return t


def login(db: Session, email: str, password: str) -> models.Teacher:
    t = db.scalar(select(models.Teacher).where(models.Teacher.email == email.strip().lower()))
    auth.check_login(email, password, t.password_hash if t else None)
    return t


def own_classroom(db: Session, teacher_id: int, classroom_id: int) -> models.Classroom:
    room = db.get(models.Classroom, classroom_id)
    if room is None or room.teacher_id != teacher_id:
        raise NotFound("classroom not found")
    return room


def own_group(db: Session, teacher_id: int, group_id: int) -> models.Group:
    g = db.get(models.Group, group_id)
    if g is None:
        raise NotFound("group not found")
    own_classroom(db, teacher_id, g.classroom_id)
    return g


def _student_count(db: Session, room_id: int) -> int:
    return db.scalar(select(func.count()).select_from(models.Student).where(models.Student.classroom_id == room_id))


def classroom_out(db: Session, room: models.Classroom) -> dict:
    return {"id": room.id, "name": room.name, "class_level": room.class_level,
            "join_code": room.join_code, "student_count": _student_count(db, room.id)}


def list_classrooms(db: Session, teacher_id: int) -> list[dict]:
    rooms = db.scalars(select(models.Classroom).where(models.Classroom.teacher_id == teacher_id).order_by(models.Classroom.id))
    return [classroom_out(db, r) for r in rooms]


def new_join_code(db: Session) -> str:
    while True:
        code = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(6))
        if not db.scalar(select(models.Classroom).where(models.Classroom.join_code == code)):
            return code


def create_classroom(db: Session, teacher_id: int, name: str, class_level: int) -> dict:
    room = models.Classroom(teacher_id=teacher_id, name=name.strip(), class_level=class_level, join_code=new_join_code(db))
    db.add(room)
    db.commit()
    return classroom_out(db, room)


def group_out(g: models.Group) -> dict:
    return {"id": g.id, "name": g.name, "student_ids": [m.student_id for m in g.members]}


def classroom_detail(db: Session, room: models.Classroom) -> dict:
    students = list(db.scalars(select(models.Student).where(models.Student.classroom_id == room.id)
                               .order_by(models.Student.display_name)))
    progress = list(db.scalars(select(models.LessonProgress).where(
        models.LessonProgress.student_id.in_([s.id for s in students])))) if students else []
    out = []
    for s in students:
        summ = analytics.student_summary([p for p in progress if p.student_id == s.id])
        out.append({"id": s.id, "display_name": s.display_name, "avatar": s.avatar, "mastery": summ["mastery"],
                    "lessons_completed": summ["lessons_completed"], "last_activity": summ["last_activity"]})
    groups = db.scalars(select(models.Group).where(models.Group.classroom_id == room.id).order_by(models.Group.id))
    return {**classroom_out(db, room), "students": out, "groups": [group_out(g) for g in groups]}


def _set_members(db: Session, g: models.Group, room_id: int, student_ids: list[str]) -> None:
    ids = set(student_ids)
    valid = set(db.scalars(select(models.Student.id).where(models.Student.id.in_(ids), models.Student.classroom_id == room_id)))
    if valid != ids:
        raise AppError("some students are not in this classroom", code="invalid_students")
    g.members = [models.GroupMember(student_id=sid) for sid in sorted(ids)]


def create_group(db: Session, room: models.Classroom, name: str, student_ids: list[str]) -> dict:
    g = models.Group(classroom_id=room.id, name=name.strip())
    _set_members(db, g, room.id, student_ids)
    db.add(g)
    db.commit()
    return group_out(g)


def update_group(db: Session, g: models.Group, name: str | None, student_ids: list[str] | None) -> dict:
    if name is not None:
        g.name = name.strip()
    if student_ids is not None:
        _set_members(db, g, g.classroom_id, student_ids)
    db.commit()
    return group_out(g)


def _assignment_out(db: Session, a: models.Assignment) -> dict:
    row = curriculum.get_row(db, a.lesson_id)
    if a.group_id is None:
        ids = list(db.scalars(select(models.Student.id).where(models.Student.classroom_id == a.classroom_id)))
    else:
        ids = list(db.scalars(select(models.GroupMember.student_id).where(models.GroupMember.group_id == a.group_id)))
    done = db.scalar(select(func.count()).select_from(models.LessonProgress).where(
        models.LessonProgress.lesson_id == a.lesson_id, models.LessonProgress.status == "completed",
        models.LessonProgress.student_id.in_(ids))) if ids else 0
    return {"id": a.id, "lesson_id": a.lesson_id, "title": curriculum.localize(row, "en")["title"],
            "subject": row.subject, "group_id": a.group_id, "due_date": a.due_date,
            "completed_count": done, "total_count": len(ids)}


def list_assignments(db: Session, room: models.Classroom) -> list[dict]:
    rows = db.scalars(select(models.Assignment).where(models.Assignment.classroom_id == room.id).order_by(models.Assignment.id))
    return [_assignment_out(db, a) for a in rows]


def create_assignment(db: Session, room: models.Classroom, lesson_id: str, group_id: int | None, due_date) -> dict:
    curriculum.get_row(db, lesson_id)
    if group_id is not None:
        g = db.get(models.Group, group_id)
        if g is None or g.classroom_id != room.id:
            raise NotFound("group not found")
    a = models.Assignment(classroom_id=room.id, lesson_id=lesson_id, group_id=group_id, due_date=due_date)
    db.add(a)
    db.commit()
    return _assignment_out(db, a)


def delete_assignment(db: Session, teacher_id: int, assignment_id: int) -> None:
    a = db.get(models.Assignment, assignment_id)
    if a is None:
        raise NotFound("assignment not found")
    own_classroom(db, teacher_id, a.classroom_id)
    db.delete(a)
    db.commit()


def own_student(db: Session, teacher_id: int, student_id: str) -> models.Student:
    s = db.get(models.Student, student_id)
    if s is None or s.classroom_id is None:
        raise NotFound("student not found")
    room = db.get(models.Classroom, s.classroom_id)
    if room is None or room.teacher_id != teacher_id:
        raise NotFound("student not found")
    return s
