from fastapi import APIRouter, Response

from ..deps import DB, DeviceToken
from ..schemas import ProgressOut, StudentAssignment, StudentCreate, StudentCreated, StudentOut, StudentPatch
from ..services import progress
from ..services import students as svc

router = APIRouter(prefix="/students", tags=["students"])


@router.post("", response_model=StudentCreated, status_code=201)
def create(db: DB, body: StudentCreate, response: Response, x_device_token: DeviceToken = None):
    student, token, created = svc.create(db, body, x_device_token)
    if not created:
        response.status_code = 200
    return {"student": student, "device_token": token}


@router.get("/{student_id}", response_model=StudentOut)
def get(db: DB, student_id: str, x_device_token: DeviceToken = None):
    return svc.authenticate(db, student_id, x_device_token)


@router.patch("/{student_id}", response_model=StudentOut)
def patch(db: DB, student_id: str, body: StudentPatch, x_device_token: DeviceToken = None):
    student = svc.authenticate(db, student_id, x_device_token)
    return svc.update(db, student, body.model_dump(exclude_unset=True))


@router.delete("/{student_id}", status_code=204)
def delete(db: DB, student_id: str, x_device_token: DeviceToken = None):
    svc.delete(db, svc.authenticate(db, student_id, x_device_token))
    return Response(status_code=204)


@router.get("/{student_id}/progress", response_model=ProgressOut)
def get_progress(db: DB, student_id: str, x_device_token: DeviceToken = None):
    return progress.progress_report(db, svc.authenticate(db, student_id, x_device_token))


@router.get("/{student_id}/assignments", response_model=list[StudentAssignment])
def assignments(db: DB, student_id: str, x_device_token: DeviceToken = None):
    return svc.assignments(db, svc.authenticate(db, student_id, x_device_token))
