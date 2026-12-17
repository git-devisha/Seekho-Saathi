from fastapi import APIRouter, Response

from ..config import get_settings
from ..deps import DB, CurrentTeacher
from ..errors import Forbidden
from ..schemas import (Analytics, AssignmentIn, AssignmentOut, ClassroomDetail, ClassroomIn, ClassroomOut, GroupIn,
                       GroupOut, GroupPatch, LoginOut, ProgressOut, TeacherLogin, TeacherOut, TeacherRegister)
from ..services import analytics, auth, progress
from ..services import classrooms as svc

router = APIRouter(prefix="/teacher", tags=["teacher"])


@router.post("/register", response_model=TeacherOut, status_code=201)
def register(db: DB, body: TeacherRegister):
    if not get_settings().allow_teacher_signup:
        raise Forbidden("teacher sign-up is disabled", code="signup_disabled")
    return svc.register(db, body.name, body.email, body.password)


@router.post("/login", response_model=LoginOut)
def login(db: DB, body: TeacherLogin):
    t = svc.login(db, body.email, body.password)
    return {"access_token": auth.issue_jwt(t.id), "teacher": t}


@router.get("/me", response_model=TeacherOut)
def me(teacher: CurrentTeacher):
    return teacher


@router.get("/classrooms", response_model=list[ClassroomOut])
def list_classrooms(db: DB, teacher: CurrentTeacher):
    return svc.list_classrooms(db, teacher.id)


@router.post("/classrooms", response_model=ClassroomOut, status_code=201)
def create_classroom(db: DB, teacher: CurrentTeacher, body: ClassroomIn):
    return svc.create_classroom(db, teacher.id, body.name, body.class_level)


@router.get("/classrooms/{cid}", response_model=ClassroomDetail)
def classroom(db: DB, teacher: CurrentTeacher, cid: int):
    return svc.classroom_detail(db, svc.own_classroom(db, teacher.id, cid))


@router.post("/classrooms/{cid}/groups", response_model=GroupOut, status_code=201)
def create_group(db: DB, teacher: CurrentTeacher, cid: int, body: GroupIn):
    return svc.create_group(db, svc.own_classroom(db, teacher.id, cid), body.name, body.student_ids)


@router.put("/groups/{gid}", response_model=GroupOut)
def update_group(db: DB, teacher: CurrentTeacher, gid: int, body: GroupPatch):
    return svc.update_group(db, svc.own_group(db, teacher.id, gid), body.name, body.student_ids)


@router.delete("/groups/{gid}", status_code=204)
def delete_group(db: DB, teacher: CurrentTeacher, gid: int):
    db.delete(svc.own_group(db, teacher.id, gid))
    db.commit()
    return Response(status_code=204)


@router.get("/classrooms/{cid}/assignments", response_model=list[AssignmentOut])
def list_assignments(db: DB, teacher: CurrentTeacher, cid: int):
    return svc.list_assignments(db, svc.own_classroom(db, teacher.id, cid))


@router.post("/classrooms/{cid}/assignments", response_model=AssignmentOut, status_code=201)
def create_assignment(db: DB, teacher: CurrentTeacher, cid: int, body: AssignmentIn):
    return svc.create_assignment(db, svc.own_classroom(db, teacher.id, cid), body.lesson_id, body.group_id,
                                 body.due_date)


@router.delete("/assignments/{aid}", status_code=204)
def delete_assignment(db: DB, teacher: CurrentTeacher, aid: int):
    svc.delete_assignment(db, teacher.id, aid)
    return Response(status_code=204)


@router.get("/classrooms/{cid}/analytics", response_model=Analytics)
def classroom_analytics(db: DB, teacher: CurrentTeacher, cid: int):
    return analytics.classroom(db, svc.own_classroom(db, teacher.id, cid).id)


@router.get("/students/{sid}/progress", response_model=ProgressOut)
def student_progress(db: DB, teacher: CurrentTeacher, sid: str):
    return progress.progress_report(db, svc.own_student(db, teacher.id, sid))
