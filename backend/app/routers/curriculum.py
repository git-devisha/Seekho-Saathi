from typing import Annotated

from fastapi import APIRouter, Query

from ..deps import DB
from ..schemas import Bundle, Language, Lesson, LessonSummary, Subject, SubjectSummary
from ..services import curriculum as svc

router = APIRouter(prefix="/curriculum", tags=["curriculum"])
ClassQ = Annotated[int, Query(ge=1, le=5)]


@router.get("/subjects", response_model=list[SubjectSummary])
def subjects(db: DB, class_level: ClassQ, language: Language = "en"):
    return svc.subjects(db, class_level, language)


@router.get("/lessons", response_model=list[LessonSummary])
def lessons(db: DB, class_level: ClassQ, subject: Subject | None = None, language: Language = "en"):
    return [svc.summary(r, language) for r in svc.lesson_rows(db, class_level, subject)]


@router.get("/lessons/{lesson_id}", response_model=Lesson)
def lesson(db: DB, lesson_id: str, language: Language = "en"):
    return svc.get_lesson(db, lesson_id, language)


@router.get("/bundle", response_model=Bundle)
def bundle(db: DB, class_level: ClassQ, language: Language = "en"):
    return svc.bundle(db, class_level, language)
