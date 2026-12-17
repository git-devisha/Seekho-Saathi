"""Definition of Done: Kannada, class 3, maths — question -> explanation + follow-up -> answer ->
feedback/hint -> practice. Mock provider, no API key, through the HTTP API."""
from app.languages import script_share

from .conftest import make_student

L = "t3-math-addition-carry"


def send(client, sid, h, message, **kw):
    r = client.post("/api/tutor/message", headers=h, json={
        "student_id": sid, "message": message, "language": "kn", "class_level": 3, "subject": "math", **kw})
    assert r.status_code == 200, r.text
    return r.json()


def assert_kannada(text):
    assert script_share(text, "kn") > 0.6, text


def test_definition_of_done_flow_kannada(client):
    sid, h = make_student(client, language="kn", class_level=3)

    # 1. question -> explanation grounded in curriculum + follow-up
    r1 = send(client, sid, h, "ದಶಕ ಸಾಗಿಸಿ ಕೂಡಿಸುವುದು ಹೇಗೆ?")
    assert r1["provider"] == "mock" and r1["explanation_type"] == "concept"
    assert_kannada(r1["text"])
    assert r1["sources"][0]["lesson_id"] == L
    assert r1["tools_used"][0] == "retrieve_curriculum_context"
    fu = r1["follow_up_question"]
    assert fu["lesson_id"] == L and fu["question_id"] == "q1" and fu["prompt"] in r1["text"]
    assert r1["quiz_question"]["id"] == "q1"
    assert "42" not in r1["text"]  # the worked example with the same sum is not shown before asking

    # 2. wrong answer with a known misconception -> encouraging feedback + misconception + hint + re-ask
    r2 = send(client, sid, h, "೩೨", pending_question={"lesson_id": L, "question_id": "q1"})
    assert r2["explanation_type"] == "feedback"
    assert r2["evaluation"] == {"correct": False, "misconception": {
        "label": "forgot-to-carry", "explanation": "ನೀನು ಬಿಡಿಗಳನ್ನು ಕೂಡಿಸಿದೆ, ಆದರೆ ಸಾಗಿಸಿದ 1 ದಶಕವನ್ನು ಮರೆತೆ."}}
    assert "ಸುಳಿವು" in r2["text"] and "detect_misconception" in r2["tools_used"]
    assert r2["follow_up_question"]["question_id"] == "q1"  # re-ask
    assert "42" not in r2["text"]  # never gives the answer away
    assert_kannada(r2["text"])

    # 3. second wrong try -> smaller hint plus a simpler worked example
    r3 = send(client, sid, h, "50", pending_question={"lesson_id": L, "question_id": "q1"})
    assert r3["evaluation"] == {"correct": False}
    assert "ಯೋಚಿಸು" in r3["text"] and r3["follow_up_question"]["question_id"] == "q1"

    # 4. correct answer -> praise + next practice question
    r4 = send(client, sid, h, "೪೨", pending_question={"lesson_id": L, "question_id": "q1"})
    assert r4["evaluation"]["correct"] is True and r4["text"].startswith("ಭೇಷ್")
    assert r4["follow_up_question"]["question_id"] != "q1"
    assert r4["quiz_question"]["id"] == r4["follow_up_question"]["question_id"]

    # 5. ask for practice explicitly
    r5 = send(client, sid, h, "ಇನ್ನೊಂದು ಅಭ್ಯಾಸ ಪ್ರಶ್ನೆ ಕೊಡು", lesson_id=L)
    assert r5["explanation_type"] == "question" and r5["quiz_question"]

    # progress was recorded from the real answers
    prog = client.get(f"/api/students/{sid}/progress", headers=h).json()
    lp = next(l for l in prog["lessons"] if l["lesson_id"] == L)
    assert lp["answered"] == 3 and lp["correct"] == 1 and lp["status"] == "in_progress"


def test_many_misses_then_explain_and_easier(client):
    sid, h = make_student(client)
    for _ in range(2):
        send(client, sid, h, "52", pending_question={"lesson_id": L, "question_id": "q2"})
    r = send(client, sid, h, "52", pending_question={"lesson_id": L, "question_id": "q2"})
    assert r["explanation_type"] == "simplified"
    assert r["follow_up_question"]["question_id"] != "q2" and r["quiz_question"]["difficulty"] == 1


def test_intents_hint_example_simpler_next(client):
    sid, h = make_student(client)
    assert send(client, sid, h, "ಸುಳಿವು ಕೊಡು", lesson_id=L)["explanation_type"] == "hint"
    assert send(client, sid, h, "ಒಂದು ಉದಾಹರಣೆ ಹೇಳು", lesson_id=L)["explanation_type"] == "example"
    assert send(client, sid, h, "ನನಗೆ ಅರ್ಥ ಆಗಲಿಲ್ಲ", lesson_id=L)["explanation_type"] == "simplified"
    nxt = send(client, sid, h, "ಮುಂದೆ ಏನು ಮಾಡಲಿ?")
    assert nxt["recommendation"]["reason_code"] in {"continue", "next_topic", "review_gap"}


def test_hindi_and_english_flows(client):
    sid, h = make_student(client, language="hi")
    r = client.post("/api/tutor/message", headers=h, json={
        "student_id": sid, "message": "हासिल वाला जोड़ कैसे करते हैं?", "language": "hi", "class_level": 3}).json()
    assert r["sources"][0]["lesson_id"] == L and script_share(r["text"], "hi") > 0.6
    r = client.post("/api/tutor/message", headers=h, json={
        "student_id": sid, "message": "how many sides does a triangle have", "language": "en", "class_level": 3}).json()
    assert r["sources"][0]["lesson_id"] == "t3-math-shapes" and script_share(r["text"], "en") > 0.9


def test_untranslated_lesson_kannada_student_uses_fallback_safely(client):
    sid, h = make_student(client)
    r = send(client, sid, h, "plant roots water", subject="evs")
    # lesson has no Kannada text: the reply may not be in Kannada script, so the mock's
    # templated answer fails the language check and the deterministic fallback is used
    assert r["sources"][0]["lesson_id"] == "t3-evs-plants"
    assert r["explanation_type"] in {"concept", "fallback"}
