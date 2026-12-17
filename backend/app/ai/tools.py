"""Tools the tutor agent may call. The executor injects the student from server context:
args models forbid extra fields, so a model can never pass student ids, SQL or code."""
import logging
from collections import Counter
from dataclasses import dataclass
from typing import Callable, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models
from ..errors import NotFound
from ..services import curriculum, evaluation, progress, recommendations, retrieval
from ..services.retrieval import words

log = logging.getLogger("seekho.agent")


@dataclass
class ToolContext:
    db: Session
    student: models.Student
    language: str
    class_level: int
    subject: str | None


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RetrieveArgs(Args):
    query: str = Field(min_length=1, max_length=300)
    subject: Literal["english", "hindi", "kannada", "math", "evs", "social"] | None = None
    lesson_id: str | None = Field(None, max_length=100)
    k: int = Field(3, ge=1, le=5)


class LessonArgs(Args):
    lesson_id: str = Field(max_length=100)


class PracticeArgs(Args):
    lesson_id: str = Field(max_length=100)
    difficulty: Literal[1, 2, 3] | None = None
    exclude_question_ids: list[str] = Field(default_factory=list, max_length=20)


class AnswerArgs(Args):
    lesson_id: str = Field(max_length=100)
    question_id: str = Field(max_length=50)
    answer: str = Field(max_length=500)


class HintArgs(Args):
    lesson_id: str = Field(max_length=100)
    question_id: str = Field(max_length=50)
    level: Literal[1, 2] = 1


class RecommendArgs(Args):
    subject: Literal["english", "hindi", "kannada", "math", "evs", "social"] | None = None
    exclude_lesson_ids: list[str] = Field(default_factory=list, max_length=20)


class ProgressArgs(Args):
    lesson_id: str | None = Field(None, max_length=100)


class UpdateProgressArgs(Args):
    event_type: Literal["quiz_answer", "tutor_turn"]
    lesson_id: str | None = Field(None, max_length=100)
    question_id: str | None = Field(None, max_length=50)
    answer: str | None = Field(None, max_length=500)


def _lesson(ctx: ToolContext, lesson_id: str) -> dict:
    return curriculum.get_lesson(ctx.db, lesson_id, ctx.language)


def _public_question(q: dict) -> dict:
    """What the model may see: no answers, so it can't leak them."""
    return {k: q.get(k) for k in ("id", "type", "prompt", "options", "difficulty", "hint")}


def retrieve_curriculum_context(ctx: ToolContext, a: RetrieveArgs) -> dict:
    hits = retrieval.get_retriever(ctx.db).search(
        a.query, language=ctx.language, class_level=ctx.class_level, subject=a.subject or ctx.subject,
        lesson_id=a.lesson_id, k=a.k)
    return {"chunks": [{"lesson_id": c.lesson_id, "title": c.title, "reference": c.reference, "kind": c.kind,
                        "language": c.language, "text": c.text[:600], "score": c.score} for c in hits]}


def get_lesson(ctx: ToolContext, a: LessonArgs) -> dict:
    les = _lesson(ctx, a.lesson_id)
    return {**{k: les[k] for k in ("id", "subject", "title", "language", "objectives", "concepts", "explanation",
                                    "examples", "activities", "revision")},
            "questions": [_public_question(q) for q in les["questions"]]}


def _mastery(ctx: ToolContext, lesson_id: str) -> tuple[float, int, set[str]]:
    p = ctx.db.scalar(select(models.LessonProgress).where(
        models.LessonProgress.student_id == ctx.student.id, models.LessonProgress.lesson_id == lesson_id))
    done = set(ctx.db.scalars(select(models.LearningEvent.question_id).where(
        models.LearningEvent.student_id == ctx.student.id, models.LearningEvent.lesson_id == lesson_id,
        models.LearningEvent.correct.is_(True))))
    return (p.mastery, p.answered, done) if p else (0.0, 0, done)


def adaptive_difficulty(mastery: float, answered: int) -> int:
    if answered == 0 or mastery < 0.4:
        return 1
    return 2 if mastery < 0.75 else 3


def reveals_answer(q: dict, text: str) -> bool:
    """True if `text` contains the question's answer as a whole word (e.g. a worked example with the same sum)."""
    seen = set(words(text))
    answers = [q["answer"], *(q.get("accepted_answers") or [])]
    return any(words(a) and set(words(a)) <= seen for a in answers)


def generate_practice_question(ctx: ToolContext, a: PracticeArgs) -> dict:
    les = _lesson(ctx, a.lesson_id)
    mastery, answered, done = _mastery(ctx, a.lesson_id)
    target = a.difficulty or adaptive_difficulty(mastery, answered)
    pool = [q for q in les["questions"] if q["id"] not in a.exclude_question_ids]
    fresh = [q for q in pool if q["id"] not in done] or pool
    if not fresh:
        return {"question": None, "target_difficulty": target, "mastery": mastery}
    q = min(fresh, key=lambda q: (abs(q["difficulty"] - target), q["difficulty"]))
    return {"lesson_id": a.lesson_id, "question": _public_question(q), "target_difficulty": target, "mastery": mastery,
            # examples that don't contain this question's answer — safe to show before asking it
            "safe_examples": [e for e in les["examples"] if not reveals_answer(q, e)]}


def evaluate_student_answer(ctx: ToolContext, a: AnswerArgs) -> dict:
    return evaluation.evaluate(_lesson(ctx, a.lesson_id), a.question_id, a.answer, ctx.language)


def generate_hint(ctx: ToolContext, a: HintArgs) -> dict:
    les = _lesson(ctx, a.lesson_id)
    q = curriculum.find_question(les, a.question_id)
    out = {"hint": q["hint"]}
    if a.level == 2:
        # a simpler worked situation — but never one that contains this question's answer
        safe = [e for e in les["examples"] if not reveals_answer(q, e)]
        if safe:
            out["example"] = safe[0]
    return out


def detect_misconception(ctx: ToolContext, a: AnswerArgs) -> dict:
    q = curriculum.find_question(_lesson(ctx, a.lesson_id), a.question_id)
    _, m = evaluation.check(q, a.answer)
    past = Counter(e.misconception for e in progress.recent_answers(ctx.db, ctx.student.id) if e.misconception)
    return {"misconception": m, "recurring": [{"label": k, "count": v} for k, v in past.most_common(3)]}


def recommend_next_activity(ctx: ToolContext, a: RecommendArgs) -> dict:
    recs = recommendations.for_student(ctx.db, ctx.student, a.subject or ctx.subject, limit=10)
    recs = [r for r in recs if r["lesson_id"] not in a.exclude_lesson_ids]
    return {"recommendation": recs[0] if recs else None}


def get_student_progress(ctx: ToolContext, a: ProgressArgs) -> dict:
    rows = progress.lesson_progress(ctx.db, ctx.student.id)
    if a.lesson_id:
        rows = [r for r in rows if r.lesson_id == a.lesson_id]
    mistakes = [{"lesson_id": e.lesson_id, "question_id": e.question_id, "misconception": e.misconception}
                for e in progress.recent_answers(ctx.db, ctx.student.id, 10) if e.correct is False]
    return {"lessons": [{"lesson_id": r.lesson_id, "status": r.status, "mastery": r.mastery, "answered": r.answered,
                         "correct": r.correct} for r in rows],
            "recent_mistakes": mistakes[:5]}


def update_student_progress(ctx: ToolContext, a: UpdateProgressArgs) -> dict:
    correct = misconception = None
    if a.event_type == "quiz_answer":
        if not (a.lesson_id and a.question_id and a.answer is not None):
            raise ValueError("quiz_answer needs lesson_id, question_id and answer")
        # correctness is computed here, never taken from the model
        q = curriculum.find_question(_lesson(ctx, a.lesson_id), a.question_id)
        correct, m = evaluation.check(q, a.answer)
        misconception = m["label"] if m else None
    elif a.lesson_id:
        curriculum.get_row(ctx.db, a.lesson_id)
    progress.record(ctx.db, ctx.student.id, a.event_type, a.lesson_id,
                    a.question_id if a.event_type == "quiz_answer" else None,
                    a.answer if a.event_type == "quiz_answer" else None, correct, misconception)
    mastery, _, _ = _mastery(ctx, a.lesson_id) if a.lesson_id else (None, 0, set())
    return {"recorded": True, "correct": correct, "mastery": mastery}


TOOLS: dict[str, tuple[type[Args], Callable, str]] = {
    "retrieve_curriculum_context": (RetrieveArgs, retrieve_curriculum_context, "Search the curriculum (BM25) for this class/language."),
    "get_lesson": (LessonArgs, get_lesson, "Full lesson content (questions without answers)."),
    "generate_practice_question": (PracticeArgs, generate_practice_question, "Pick a curriculum question; difficulty adapts to mastery if omitted."),
    "evaluate_student_answer": (AnswerArgs, evaluate_student_answer, "Deterministically check an answer."),
    "generate_hint": (HintArgs, generate_hint, "Hint for a question; level 2 adds a simpler example."),
    "detect_misconception": (AnswerArgs, detect_misconception, "Match a wrong answer to a known misconception."),
    "recommend_next_activity": (RecommendArgs, recommend_next_activity, "Next lesson to do, from the student's progress."),
    "get_student_progress": (ProgressArgs, get_student_progress, "Student mastery and recent mistakes."),
    "update_student_progress": (UpdateProgressArgs, update_student_progress, "Record a quiz answer or tutor turn."),
}


def specs() -> dict:
    return {name: {"description": d, "schema": m.model_json_schema()} for name, (m, _, d) in TOOLS.items()}


def execute(ctx: ToolContext, name: str, raw_args) -> dict:
    """Validate and run one tool call. Never raises: errors come back as {"ok": False}."""
    if name not in TOOLS:
        log.warning("tool_rejected", extra={"tool": str(name)[:50], "reason": "unknown_tool"})
        return {"ok": False, "error": "unknown_tool"}
    model, fn, _ = TOOLS[name]
    try:
        args = model.model_validate(raw_args if isinstance(raw_args, dict) else {})
    except ValidationError as e:
        log.warning("tool_rejected", extra={"tool": name, "reason": "invalid_args",
                                            "fields": [".".join(map(str, err["loc"])) for err in e.errors()]})
        return {"ok": False, "error": "invalid_args"}
    try:
        return {"ok": True, "result": fn(ctx, args)}
    except (NotFound, ValueError) as e:
        log.info("tool_failed", extra={"tool": name, "reason": str(e)[:100]})
        return {"ok": False, "error": str(e)[:200]}
