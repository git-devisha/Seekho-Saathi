from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from . import models
from .db import get_db
from .errors import Unauthorized
from .services import auth

DB = Annotated[Session, Depends(get_db)]
DeviceToken = Annotated[str | None, Header(alias="X-Device-Token")]


def current_teacher(db: DB, authorization: Annotated[str | None, Header()] = None) -> models.Teacher:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise Unauthorized("missing bearer token")
    teacher = db.get(models.Teacher, auth.decode_jwt(authorization[7:].strip()))
    if teacher is None:
        raise Unauthorized("invalid token")
    return teacher


CurrentTeacher = Annotated[models.Teacher, Depends(current_teacher)]
