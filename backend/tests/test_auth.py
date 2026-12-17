import uuid

from .conftest import login, make_student, make_teacher


# ---- students ----
def test_student_token_boundary(client):
    a, ha = make_student(client)
    b, hb = make_student(client)
    assert client.get(f"/api/students/{a}", headers=ha).status_code == 200
    assert client.get(f"/api/students/{a}", headers=hb).status_code == 403
    assert client.get(f"/api/students/{a}").status_code == 403
    assert client.get(f"/api/students/{a}/progress", headers=hb).status_code == 403
    assert client.patch(f"/api/students/{a}", json={"display_name": "X"}, headers=hb).status_code == 403
    assert client.delete(f"/api/students/{a}", headers=hb).status_code == 403
    r = client.post("/api/tutor/message", headers=hb,
                    json={"student_id": a, "message": "hi", "language": "kn", "class_level": 3})
    assert r.status_code == 403


def test_student_recreate_requires_token(client):
    sid, h = make_student(client)
    body = {"id": sid, "display_name": "Asha", "avatar": "tiger", "class_level": 3, "language": "kn"}
    assert client.post("/api/students", json=body).status_code == 409
    r = client.post("/api/students", json={**body, "display_name": "Asha2"}, headers=h)
    assert r.status_code == 200 and r.json()["student"]["display_name"] == "Asha2"


def test_student_patch_delete_and_join(client, db):
    t, _ = make_teacher(db)
    from app.services.classrooms import create_classroom

    room = create_classroom(db, t.id, "3A", 3)
    sid, h = make_student(client, classroom_code=room["join_code"].lower())
    assert client.get(f"/api/students/{sid}", headers=h).json()["classroom_id"] == room["id"]
    assert client.patch(f"/api/students/{sid}", json={"classroom_code": "NOPE00"}, headers=h).status_code == 404
    r = client.patch(f"/api/students/{sid}", json={"language": "hi", "class_level": 4}, headers=h).json()
    assert r["language"] == "hi" and r["class_level"] == 4
    assert client.delete(f"/api/students/{sid}", headers=h).status_code == 204
    assert client.get(f"/api/students/{sid}", headers=h).status_code == 404


def test_student_validation(client):
    r = client.post("/api/students", json={"id": str(uuid.uuid4()), "display_name": "x" * 31, "avatar": "a",
                                           "class_level": 3, "language": "kn"})
    assert r.status_code == 422


# ---- teachers ----
def test_teacher_bad_password_401(client, db):
    t, _ = make_teacher(db)
    r = client.post("/api/teacher/login", json={"email": t.email, "password": "wrong password!"})
    assert r.status_code == 401 and r.json()["error"]["message"] == "invalid email or password"
    r = client.post("/api/teacher/login", json={"email": "nobody@x.in", "password": "wrong password!"})
    assert r.status_code == 401 and r.json()["error"]["message"] == "invalid email or password"


def test_teacher_login_rate_limited(client, db):
    t, pw = make_teacher(db)
    for _ in range(5):
        assert client.post("/api/teacher/login", json={"email": t.email, "password": "nope-nope-nope"}).status_code == 401
    r = client.post("/api/teacher/login", json={"email": t.email, "password": pw})
    assert r.status_code == 429


def test_teacher_signup_disabled_by_default(client):
    r = client.post("/api/teacher/register", json={"name": "A", "email": "a@b.in", "password": "0123456789"})
    assert r.status_code == 403


def test_teacher_jwt_required(client):
    assert client.get("/api/teacher/me").status_code == 401
    assert client.get("/api/teacher/me", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_cross_teacher_isolation(client, db):
    t1, pw1 = make_teacher(db)
    t2, pw2 = make_teacher(db)
    h1, h2 = login(client, t1.email, pw1), login(client, t2.email, pw2)
    assert client.get("/api/teacher/me", headers=h1).json()["email"] == t1.email
    room = client.post("/api/teacher/classrooms", json={"name": "3B", "class_level": 3}, headers=h1).json()
    assert room["student_count"] == 0 and len(room["join_code"]) == 6
    cid = room["id"]
    assert client.get(f"/api/teacher/classrooms/{cid}", headers=h2).status_code == 404
    assert client.get(f"/api/teacher/classrooms/{cid}/analytics", headers=h2).status_code == 404
    assert client.post(f"/api/teacher/classrooms/{cid}/groups", json={"name": "g"}, headers=h2).status_code == 404
    assert client.get("/api/teacher/classrooms", headers=h2).json() == []

    sid, hs = make_student(client, classroom_code=room["join_code"])
    assert client.get(f"/api/teacher/students/{sid}/progress", headers=h2).status_code == 404
    assert client.get(f"/api/teacher/students/{sid}/progress", headers=h1).status_code == 200

    g = client.post(f"/api/teacher/classrooms/{cid}/groups", json={"name": "Stars", "student_ids": [sid]}, headers=h1).json()
    assert g["student_ids"] == [sid]
    assert client.put(f"/api/teacher/groups/{g['id']}", json={"name": "x"}, headers=h2).status_code == 404
    a = client.post(f"/api/teacher/classrooms/{cid}/assignments", json={"lesson_id": "t3-math-shapes", "group_id": g["id"]},
                    headers=h1).json()
    assert a["total_count"] == 1 and a["completed_count"] == 0
    assert client.delete(f"/api/teacher/assignments/{a['id']}", headers=h2).status_code == 404
    mine = client.get(f"/api/students/{sid}/assignments", headers=hs).json()
    assert mine[0]["lesson_id"] == "t3-math-shapes" and mine[0]["completed"] is False
    recs = client.get(f"/api/students/{sid}/progress", headers=hs).json()["recommendations"]
    assert recs[0]["reason_code"] == "assigned"


def test_analytics_empty_then_real(client, db):
    t, pw = make_teacher(db)
    h = login(client, t.email, pw)
    room = client.post("/api/teacher/classrooms", json={"name": "3C", "class_level": 3}, headers=h).json()
    an = client.get(f"/api/teacher/classrooms/{room['id']}/analytics", headers=h).json()
    assert an["has_data"] is False and an["subjects"] == []

    sid, hs = make_student(client, classroom_code=room["join_code"])
    events = [{"event_id": str(uuid.uuid4()), "type": "quiz_answer", "lesson_id": "t3-math-addition-carry",
               "question_id": "q1", "answer": "32", "occurred_at": "2026-11-01T10:00:00Z"} for _ in range(3)]
    client.post("/api/sync/events", json={"student_id": sid, "events": events}, headers=hs)
    an = client.get(f"/api/teacher/classrooms/{room['id']}/analytics", headers=h).json()
    assert an["has_data"] is True
    assert an["misconceptions"] == [{"label": "forgot-to-carry", "count": 3}]
    assert an["gaps"][0]["question_id"] == "q1" and an["gaps"][0]["correct_rate"] == 0
    assert an["students_needing_help"][0]["id"] == sid
    detail = client.get(f"/api/teacher/classrooms/{room['id']}", headers=h).json()
    assert detail["student_count"] == 1 and detail["students"][0]["mastery"] == 0
