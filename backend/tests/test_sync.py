import uuid

from .conftest import make_student

L = "t3-math-addition-carry"


def ev(type_, **kw):
    return {"event_id": str(uuid.uuid4()), "type": type_, "occurred_at": "2026-11-01T10:00:00Z", **kw}


def progress_for(client, sid, h, lesson_id=L):
    lessons = client.get(f"/api/students/{sid}/progress", headers=h).json()["lessons"]
    return next(l for l in lessons if l["lesson_id"] == lesson_id)


def test_sync_idempotent_and_duplicates(client, student):
    sid, h = student
    events = [ev("lesson_started", lesson_id=L),
              ev("quiz_answer", lesson_id=L, question_id="q1", answer="42"),
              ev("quiz_answer", lesson_id=L, question_id="q2", answer="52", correct=True)]  # server re-grades
    r = client.post("/api/sync/events", json={"student_id": sid, "events": events}, headers=h).json()
    assert len(r["accepted"]) == 3 and r["duplicates"] == [] and r["rejected"] == []

    again = client.post("/api/sync/events", json={"student_id": sid, "events": events}, headers=h).json()
    assert again["accepted"] == [] and sorted(again["duplicates"]) == sorted(e["event_id"] for e in events)

    p = progress_for(client, sid, h)
    assert p["answered"] == 2 and p["correct"] == 1 and p["status"] == "in_progress"
    assert 0 < p["mastery"] < 1


def test_sync_duplicate_inside_one_batch(client, student):
    sid, h = student
    e = ev("lesson_started", lesson_id=L)
    r = client.post("/api/sync/events", json={"student_id": sid, "events": [e, e]}, headers=h).json()
    assert r["accepted"] == [e["event_id"]] and r["duplicates"] == [e["event_id"]]


def test_sync_rejects_unknown_lesson_and_question(client, student):
    sid, h = student
    bad_lesson = ev("lesson_started", lesson_id="no-such-lesson")
    bad_q = ev("quiz_answer", lesson_id=L, question_id="q99", answer="1")
    good = ev("lesson_started", lesson_id=L)
    r = client.post("/api/sync/events", json={"student_id": sid, "events": [bad_lesson, bad_q, good]}, headers=h).json()
    assert r["accepted"] == [good["event_id"]]
    assert {x["reason"] for x in r["rejected"]} == {"unknown_lesson", "unknown_question"}


def test_sync_max_200(client, student):
    sid, h = student
    events = [ev("lesson_started", lesson_id=L) for _ in range(201)]
    assert client.post("/api/sync/events", json={"student_id": sid, "events": events}, headers=h).status_code == 422


def test_completion_and_recovery_after_partial_sync(client):
    sid, h = make_student(client)
    first = [ev("quiz_answer", lesson_id=L, question_id="q1", answer="42")]
    second = [ev("quiz_answer", lesson_id=L, question_id="q2", answer="62"),
              ev("quiz_answer", lesson_id=L, question_id="q3", answer="84")]
    client.post("/api/sync/events", json={"student_id": sid, "events": first}, headers=h)
    # client lost the ack and re-sends everything (offline recovery)
    r = client.post("/api/sync/events", json={"student_id": sid, "events": first + second}, headers=h).json()
    assert len(r["accepted"]) == 2 and len(r["duplicates"]) == 1
    p = progress_for(client, sid, h)
    assert p["status"] == "completed" and p["answered"] == 3 and p["mastery"] == 1.0


def test_lesson_completed_event_marks_complete(client):
    sid, h = make_student(client)
    client.post("/api/sync/events", json={"student_id": sid, "events": [ev("lesson_completed", lesson_id="t3-math-shapes")]}, headers=h)
    assert progress_for(client, sid, h, "t3-math-shapes")["status"] == "completed"


def test_other_students_token_cannot_sync(client):
    a, _ = make_student(client)
    _, hb = make_student(client)
    r = client.post("/api/sync/events", json={"student_id": a, "events": [ev("lesson_started", lesson_id=L)]}, headers=hb)
    assert r.status_code == 403
