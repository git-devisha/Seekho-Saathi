"""Read and validate curriculum JSON files (docs/CURRICULUM_FORMAT.md)."""
import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from ..schemas import Question, Source

DATA_DIR = Path(__file__).parent / "data"


class Translation(BaseModel):
    title: str = Field(min_length=1)
    objectives: list[str]
    concepts: list[str]
    explanation: str = Field(min_length=1)
    examples: list[str]
    activities: list[str]
    revision: list[str] = Field(default_factory=list)
    questions: list[Question] = Field(min_length=1)

    @model_validator(mode="after")
    def _mcq_answer_in_options(self):
        for q in self.questions:
            if q.type == "mcq" and (not q.options or q.answer not in q.options):
                raise ValueError(f"question {q.id}: mcq answer must be one of options")
        return self


class LessonFile(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]+$")
    class_level: int = Field(ge=1, le=5)
    subject: Literal["english", "hindi", "kannada", "math", "evs", "social"]
    topic_key: str = Field(min_length=1)
    teaches_language: Literal["hi", "kn"] | None = None
    source: Source
    translations: dict[Literal["en", "hi", "kn"], Translation]

    @model_validator(mode="after")
    def _consistent(self):
        if "en" not in self.translations:
            raise ValueError(f"{self.id}: English translation is required (fallback)")
        if self.subject == "hindi" and not self.teaches_language:
            self.teaches_language = "hi"
        elif self.subject == "kannada" and not self.teaches_language:
            self.teaches_language = "kn"
        ref = {q.id: (q.type, q.difficulty) for q in self.translations["en"].questions}
        for lang, t in self.translations.items():
            got = {q.id: (q.type, q.difficulty) for q in t.questions}
            if got != ref:
                raise ValueError(f"{self.id}/{lang}: question ids/types/difficulty differ from en")
        return self


def load_file(path: Path) -> list[LessonFile]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError(f"{path}: expected a JSON array of lessons")
    return [LessonFile.model_validate(item) for item in raw]


def curriculum_files(data_dir: Path = DATA_DIR) -> list[Path]:
    return sorted(data_dir.glob("class*/*.json"))


def load_all(data_dir: Path = DATA_DIR) -> list[LessonFile]:
    lessons: list[LessonFile] = []
    seen: set[str] = set()
    for path in curriculum_files(data_dir):
        for lesson in load_file(path):
            if lesson.id in seen:
                raise ValueError(f"duplicate lesson id {lesson.id} in {path}")
            seen.add(lesson.id)
            lessons.append(lesson)
    return lessons
