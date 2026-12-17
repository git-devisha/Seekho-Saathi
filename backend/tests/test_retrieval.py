import pytest

from app.services.retrieval import get_retriever, tokenize


def test_tokenizer_keeps_indic_words_whole():
    assert "ಸಂಕಲನ" in tokenize("ಸಂಕಲನ, ಹೇಗೆ?")
    assert "जोड़" in tokenize("हासिल वाला जोड़!")
    assert "adding" in tokenize("Adding, with CARRYING.")
    assert "42" in tokenize("४२") and "42" in tokenize("೪೨")


@pytest.mark.parametrize("query,language,expected", [
    ("how do I add with carrying", "en", "t3-math-addition-carry"),
    ("हासिल वाला जोड़ कैसे करें", "hi", "t3-math-addition-carry"),
    ("ದಶಕ ಸಾಗಿಸಿ ಕೂಡಿಸುವುದು ಹೇಗೆ", "kn", "t3-math-addition-carry"),
    ("how many sides does a triangle have", "en", "t3-math-shapes"),
    ("ತ್ರಿಭುಜಕ್ಕೆ ಎಷ್ಟು ಬದಿಗಳು", "kn", "t3-math-shapes"),
    ("पौधे की जड़ क्या करती है", "hi", "t3-evs-plants"),
    ("what do roots of a plant do", "en", "t3-evs-plants"),
])
def test_retrieval_finds_right_lesson(db, query, language, expected):
    hits = get_retriever(db).search(query, language=language, class_level=3)
    assert hits and hits[0].lesson_id == expected
    assert hits[0].title and hits[0].reference


def test_cross_language_fallback_to_english(db):
    # plants lesson has no Kannada text; an English query from a kn student still finds it (en chunks)
    hits = get_retriever(db).search("plant roots water", language="kn", class_level=3, subject="evs")
    assert hits[0].lesson_id == "t3-evs-plants" and hits[0].language == "en"


def test_metadata_filters(db):
    r = get_retriever(db)
    assert all(h.subject == "math" for h in r.search("count", language="en", class_level=3, subject="math"))
    hits = r.search("count fingers", language="en", class_level=1)
    assert hits[0].lesson_id == "t1-math-counting"
    assert all(h.lesson_id == "t3-math-shapes" for h in r.search("sides", language="en", lesson_id="t3-math-shapes"))
