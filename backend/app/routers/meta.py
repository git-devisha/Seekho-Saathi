from fastapi import APIRouter
from sqlalchemy import func, select, text

from .. import models
from ..deps import DB
from ..languages import LANGUAGES
from .tutor import get_provider_cached

router = APIRouter(tags=["meta"])


@router.get("/health")
def health(db: DB):
    db.execute(text("SELECT 1"))
    count = db.scalar(select(func.count()).select_from(models.Lesson))
    return {"status": "ok", "ai_provider": get_provider_cached().name, "db": "ok", "curriculum_lessons": count}


@router.get("/meta/languages")
def languages():
    return list(LANGUAGES.values())
