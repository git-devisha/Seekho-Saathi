import tempfile
from pathlib import Path

from sqlalchemy import create_engine, inspect

from .conftest import alembic_upgrade


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body == {"status": "ok", "ai_provider": "mock", "db": "ok", "curriculum_lessons": 4}
    assert r.headers["X-Request-ID"]


def test_languages(client):
    langs = {l["code"]: l for l in client.get("/api/meta/languages").json()}
    assert set(langs) == {"en", "hi", "kn"}
    assert langs["kn"]["script"] == "Kannada" and langs["hi"]["stt_locale"] == "hi-IN"


def test_alembic_migrations_on_fresh_db():
    path = Path(tempfile.mkdtemp()) / "fresh.db"
    url = f"sqlite:///{path.as_posix()}"
    alembic_upgrade(url)
    engine = create_engine(url)
    tables = set(inspect(engine).get_table_names())
    engine.dispose()
    assert {"teachers", "classrooms", "students", "groups", "group_members", "assignments", "lessons",
            "learning_events", "lesson_progress", "alembic_version"} <= tables


def test_error_shape(client):
    r = client.get("/api/curriculum/lessons/nope")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "not_found"
    r = client.get("/api/curriculum/lessons?class_level=9")
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_subjects_and_lessons(client):
    subj = client.get("/api/curriculum/subjects?class_level=3&language=kn").json()
    assert [s["subject"] for s in subj] == ["math", "evs"]
    assert subj[0]["title"] == "ಗಣಿತ" and subj[0]["lesson_count"] == 2
    lessons = client.get("/api/curriculum/lessons?class_level=3&subject=math&language=kn").json()
    assert lessons[0]["id"] == "t3-math-addition-carry" and lessons[0]["language"] == "kn"
    assert lessons[0]["fallback_language"] is False


def test_lesson_language_fallback(client):
    les = client.get("/api/curriculum/lessons/t3-evs-plants?language=kn").json()
    assert les["fallback_language"] is True and les["language"] == "en"
    assert les["title"] == "Parts of a plant"
    hi = client.get("/api/curriculum/lessons/t3-evs-plants?language=hi").json()
    assert hi["fallback_language"] is False and hi["title"] == "पौधे के भाग"


def test_bundle_version_is_content_hash(client):
    a = client.get("/api/curriculum/bundle?class_level=3&language=kn").json()
    b = client.get("/api/curriculum/bundle?class_level=3&language=kn").json()
    c = client.get("/api/curriculum/bundle?class_level=3&language=hi").json()
    assert a["version"] == b["version"] != c["version"]
    assert len(a["lessons"]) == 3
    assert a["lessons"][0]["questions"][0]["answer"] == "42"


def test_seed_demo_is_flagged_and_has_no_events(db, monkeypatch):
    from app import models
    from app.config import get_settings
    from app.seed import DEMO_JOIN_CODE, seed_demo

    monkeypatch.setattr(get_settings(), "demo_teacher_email", "Demo@School.in")
    monkeypatch.setattr(get_settings(), "demo_teacher_password", "demo-password-123")
    assert seed_demo(db) == "demo@school.in"
    assert seed_demo(db) == "demo@school.in"  # idempotent
    t = db.query(models.Teacher).filter_by(email="demo@school.in").one()
    room = db.query(models.Classroom).filter_by(join_code=DEMO_JOIN_CODE).one()
    assert t.is_demo and room.is_demo and room.teacher_id == t.id and room.name == "Class 3 (Demo)"
    assert db.query(models.LearningEvent).join(models.Student).filter(models.Student.classroom_id == room.id).count() == 0
