"""Deterministic answer checking. Mirrored in the frontend for offline use."""
import re
import unicodedata

from .curriculum import find_question

# Devanagari ०-९ (U+0966..) and Kannada ೦-೯ (U+0CE6..) -> ASCII
_DIGITS = {**{0x0966 + i: str(i) for i in range(10)}, **{0x0CE6 + i: str(i) for i in range(10)}}

PRAISE = {
    "en": "Well done! That is correct.",
    "hi": "शाबाश! यह सही है।",
    "kn": "ಭೇಷ್! ಇದು ಸರಿ.",
}
TRY_AGAIN = {
    "en": "Not quite. Good try — let us look again.",
    "hi": "अभी नहीं। अच्छी कोशिश — चलो फिर से देखें।",
    "kn": "ಇನ್ನೂ ಇಲ್ಲ. ಒಳ್ಳೆಯ ಪ್ರಯತ್ನ — ಮತ್ತೊಮ್ಮೆ ನೋಡೋಣ.",
}


def normalize(text: str) -> str:
    """trim, lowercase, collapse spaces, native digits -> ASCII, drop trailing punctuation (. ! ? । ॥ , ...)."""
    t = re.sub(r"\s+", " ", text.translate(_DIGITS).strip().lower())
    while t and (unicodedata.category(t[-1]).startswith("P") or t[-1] == " "):
        t = t[:-1]
    return t


def check(question: dict, answer: str) -> tuple[bool, dict | None]:
    """(correct, matched misconception or None)."""
    given = normalize(answer)
    accepted = {normalize(question["answer"])} | {normalize(a) for a in question.get("accepted_answers") or []}
    if given in accepted:
        return True, None
    for m in question.get("misconceptions") or []:
        if normalize(m["wrong_answer"]) == given:
            return False, {"label": m["label"], "explanation": m["explanation"]}
    return False, None


def evaluate(lesson: dict, question_id: str, answer: str, language: str) -> dict:
    """Evaluation dict for a localized lesson (see schemas.Evaluation)."""
    q = find_question(lesson, question_id)
    lang = language
    correct, misconception = check(q, answer)
    return {
        "correct": correct,
        "feedback": PRAISE[lang] if correct else TRY_AGAIN[lang],
        "explanation": q["explanation"],
        "hint": None if correct else q["hint"],
        "misconception": misconception,
    }
