from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, Depends

from ..ai import agent
from ..ai.providers import Provider, get_provider
from ..config import get_settings
from ..deps import DB, DeviceToken
from ..schemas import TutorIn, TutorResponse
from ..services import students

router = APIRouter(prefix="/tutor", tags=["tutor"])


@lru_cache
def get_provider_cached() -> Provider:
    return get_provider(get_settings())


@router.post("/message", response_model=TutorResponse, response_model_exclude_none=True)
def message(db: DB, body: TutorIn, provider: Annotated[Provider, Depends(get_provider_cached)],
            x_device_token: DeviceToken = None):
    student = students.authenticate(db, body.student_id, x_device_token)
    return agent.run(db, student, body, provider).response
