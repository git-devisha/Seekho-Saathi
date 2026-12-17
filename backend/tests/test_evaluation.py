from app.services.evaluation import check, normalize


def test_normalize():
    assert normalize("  Forty   Two ") == "forty two"
    assert normalize("४२") == "42" and normalize("೪೨") == "42"
    assert normalize("I am fine, thank you.") == "i am fine, thank you"
    assert normalize("मैं ठीक हूँ।") == "मैं ठीक हूँ" and normalize("ಹೌದು !") == "ಹೌದು" and normalize("1/2?!") == "1/2"


def test_check_misconception_and_accepted():
    q = {"answer": "42", "accepted_answers": ["forty-two"],
         "misconceptions": [{"wrong_answer": "32", "label": "forgot-to-carry", "explanation": "x"}]}
    assert check(q, " 42 ") == (True, None)
    assert check(q, "FORTY-TWO") == (True, None)
    assert check(q, "32") == (False, {"label": "forgot-to-carry", "explanation": "x"})
    assert check(q, "50") == (False, None)


def test_evaluate_endpoint_native_digits(client, student):
    sid, h = student
    body = {"student_id": sid, "lesson_id": "t3-math-addition-carry", "question_id": "q1", "language": "kn"}
    r = client.post("/api/quiz/evaluate", json={**body, "answer": "೪೨"}, headers=h).json()
    assert r["correct"] is True and r["feedback"] == "ಭೇಷ್! ಇದು ಸರಿ." and r.get("hint") is None

    r = client.post("/api/quiz/evaluate", json={**body, "answer": "೩೨"}, headers=h).json()
    assert r["correct"] is False
    assert r["misconception"]["label"] == "forgot-to-carry"
    assert r["hint"].startswith("ಮೊದಲು")

    r = client.post("/api/quiz/evaluate", json={**body, "language": "hi", "answer": "४२"}, headers=h).json()
    assert r["correct"] is True


def test_evaluate_requires_token(client, student):
    sid, _ = student
    r = client.post("/api/quiz/evaluate", json={"student_id": sid, "lesson_id": "t3-math-addition-carry",
                                                "question_id": "q1", "answer": "42", "language": "en"})
    assert r.status_code == 403
