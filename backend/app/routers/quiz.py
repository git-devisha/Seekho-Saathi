from fastapi import APIRouter

from ..deps import DB, DeviceToken
from ..schemas import EvaluateIn, Evaluation
from ..services import curriculum, evaluation, students

router = APIRouter(prefix="/quiz", tags=["quiz"])


@router.post("/evaluate", response_model=Evaluation)
def evaluate(db: DB, body: EvaluateIn, x_device_token: DeviceToken = None):
    students.authenticate(db, body.student_id, x_device_token)
    lesson = curriculum.get_lesson(db, body.lesson_id, body.language)
    return evaluation.evaluate(lesson, body.question_id, body.answer, body.language)
