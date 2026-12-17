"""Every curriculum file shipped in app/curriculum/data must match docs/CURRICULUM_FORMAT.md."""
import pytest

from app.curriculum.loader import DATA_DIR, curriculum_files, load_all, load_file

FILES = curriculum_files(DATA_DIR)


@pytest.mark.skipif(not FILES, reason="no curriculum files yet")
@pytest.mark.parametrize("path", FILES, ids=lambda p: f"{p.parent.name}/{p.name}")
def test_curriculum_file_valid(path):
    lessons = load_file(path)
    assert lessons, f"{path} is empty"
    for lesson in lessons:
        assert f"class{lesson.class_level}" == path.parent.name, f"{lesson.id} class_level vs folder"
        assert lesson.subject == path.stem, f"{lesson.id} subject vs file name"
        assert set(lesson.translations) == {"en", "hi", "kn"}, f"{lesson.id} missing translations"
        en = lesson.translations["en"]
        for q in en.questions:
            if q.type == "number":
                assert q.answer.isascii(), f"{lesson.id}/{q.id}: numeric answer must use ASCII digits"
        for lang, t in lesson.translations.items():
            for q in t.questions:
                if q.type == "number":
                    assert q.answer == next(e.answer for e in en.questions if e.id == q.id), f"{lesson.id}/{lang}/{q.id}"


@pytest.mark.skipif(not FILES, reason="no curriculum files yet")
def test_lesson_ids_unique_across_files():
    load_all(DATA_DIR)  # raises on duplicates


def test_fixture_curriculum_valid():
    from .conftest import FIXTURE_CURRICULUM

    assert len(load_all(FIXTURE_CURRICULUM)) == 4
