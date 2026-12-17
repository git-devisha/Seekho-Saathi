from fastapi import APIRouter

from ..deps import DB, DeviceToken
from ..schemas import SyncIn, SyncOut
from ..services import progress, students

router = APIRouter(prefix="/sync", tags=["sync"])


@router.post("/events", response_model=SyncOut)
def sync_events(db: DB, body: SyncIn, x_device_token: DeviceToken = None):
    student = students.authenticate(db, body.student_id, x_device_token)
    return progress.ingest(db, student.id, body.events)
