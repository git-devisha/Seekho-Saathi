import os
import tempfile
import uuid
from pathlib import Path

# Must be set before the app is imported (engine is created at import time).
_TMP = Path(tempfile.mkdtemp(prefix="seekho-test-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_TMP / 'test.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-not-for-prod"
os.environ["AI_PROVIDER"] = "mock"
os.environ["DEMO_TEACHER_EMAIL"] = ""
os.environ["ALLOW_TEACHER_SIGNUP"] = "false"

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

BACKEND = Path(__file__).resolve().parent.parent
FIXTURE_CURRICULUM = Path(__file__).parent / "fixtures" / "curriculum"


def alembic_upgrade(url: str) -> None:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url)
    cfg.attributes["configure_logger"] = False
    command.upgrade(cfg, "head")


@pytest.fixture(scope="session")
def app():
    alembic_upgrade(os.environ["DATABASE_URL"])
    from app.db import SessionLocal
    from app.main import app as fastapi_app
    from app.seed import seed_lessons

    with SessionLocal() as db:
        seed_lessons(db, FIXTURE_CURRICULUM)
    return fastapi_app


@pytest.fixture
def client(app):
    from app.services.auth import login_limiter

    login_limiter.reset()
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db(app):
    from app.db import SessionLocal

    with SessionLocal() as s:
        yield s


def make_student(client, language="kn", class_level=3, classroom_code=None):
    sid = str(uuid.uuid4())
    body = {"id": sid, "display_name": "Asha", "avatar": "tiger", "class_level": class_level, "language": language}
    if classroom_code:
        body["classroom_code"] = classroom_code
    r = client.post("/api/students", json=body)
    assert r.status_code == 201, r.text
    return sid, {"X-Device-Token": r.json()["device_token"]}


@pytest.fixture
def student(client):
    return make_student(client)


def make_teacher(db, password="correct horse battery"):
    from app import models
    from app.services.auth import hash_password

    t = models.Teacher(name="T", email=f"t{uuid.uuid4().hex[:8]}@school.in", password_hash=hash_password(password))
    db.add(t)
    db.commit()
    return t, password


def login(client, email, password):
    r = client.post("/api/teacher/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
