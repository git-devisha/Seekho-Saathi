"""Pydantic models for the HTTP contract in docs/API.md."""
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

Language = Literal["en", "hi", "kn"]
Subject = Literal["english", "hindi", "kannada", "math", "evs", "social"]
ExplanationType = Literal["concept", "example", "hint", "feedback", "simplified", "question", "redirect", "fallback"]
UUID_RE = r"^[0-9a-fA-F-]{36}$"


# ---- curriculum ----
class Misconception(BaseModel):
    wrong_answer: str
    label: str
    explanation: str


class Question(BaseModel):
    id: str
    type: Literal["mcq", "number", "text"]
    prompt: str
    options: list[str] | None = None
    answer: str
    accepted_answers: list[str] | None = None
    explanation: str
    hint: str
    difficulty: Literal[1, 2, 3]
    misconceptions: list[Misconception] | None = None


class Source(BaseModel):
    framework: str
    reference: str
    note: str


class LessonSummary(BaseModel):
    id: str
    class_level: int
    subject: Subject
    topic_key: str
    title: str
    language: Language
    fallback_language: bool


class Lesson(LessonSummary):
    objectives: list[str]
    concepts: list[str]
    explanation: str
    examples: list[str]
    activities: list[str]
    revision: list[str] = Field(default_factory=list)
    questions: list[Question]
    source: Source
    teaches_language: Literal["hi", "kn"] | None = None


class SubjectSummary(BaseModel):
    subject: Subject
    title: str
    lesson_count: int


class Bundle(BaseModel):
    version: str
    lessons: list[Lesson]


# ---- students ----
class StudentCreate(BaseModel):
    id: str = Field(pattern=UUID_RE)
    display_name: str = Field(min_length=1, max_length=30)
    avatar: str = Field(min_length=1, max_length=50)
    class_level: int = Field(ge=1, le=5)
    language: Language
    classroom_code: str | None = Field(None, max_length=16)

    @field_validator("display_name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("display_name required")
        return v


class StudentPatch(BaseModel):
    display_name: str | None = Field(None, min_length=1, max_length=30)
    avatar: str | None = Field(None, min_length=1, max_length=50)
    class_level: int | None = Field(None, ge=1, le=5)
    language: Language | None = None
    classroom_code: str | None = Field(None, max_length=16)


class StudentOut(BaseModel):
    id: str
    display_name: str
    avatar: str
    class_level: int
    language: Language
    classroom_id: int | None = None


class StudentCreated(BaseModel):
    student: StudentOut
    device_token: str


class Recommendation(BaseModel):
    lesson_id: str
    title: str
    reason_code: Literal["continue", "review_gap", "next_topic", "assigned"]
    reason: str


class LessonProgressOut(BaseModel):
    lesson_id: str
    title: str
    subject: str
    status: Literal["not_started", "in_progress", "completed"]
    attempts: int
    correct: int
    answered: int
    mastery: float
    last_activity: datetime | None


class SubjectProgress(BaseModel):
    subject: str
    mastery: float
    lessons_completed: int


class ProgressOut(BaseModel):
    lessons: list[LessonProgressOut]
    subjects: list[SubjectProgress]
    recommendations: list[Recommendation]


class StudentAssignment(BaseModel):
    id: int
    lesson_id: str
    title: str
    subject: str
    due_date: date | None = None
    completed: bool


# ---- quiz & sync ----
class EvaluateIn(BaseModel):
    student_id: str
    lesson_id: str
    question_id: str
    answer: str = Field(max_length=500)
    language: Language


class MisconceptionOut(BaseModel):
    label: str
    explanation: str


class Evaluation(BaseModel):
    correct: bool
    feedback: str
    explanation: str
    hint: str | None = None
    misconception: MisconceptionOut | None = None


EventType = Literal["lesson_started", "lesson_completed", "quiz_answer", "tutor_turn"]


class EventIn(BaseModel):
    event_id: str = Field(pattern=UUID_RE)
    type: EventType
    lesson_id: str | None = None
    question_id: str | None = None
    answer: str | None = Field(None, max_length=500)
    correct: bool | None = None
    occurred_at: datetime


class SyncIn(BaseModel):
    student_id: str
    events: list[EventIn] = Field(max_length=200)


class Rejected(BaseModel):
    event_id: str
    reason: str


class SyncOut(BaseModel):
    accepted: list[str]
    duplicates: list[str]
    rejected: list[Rejected]


# ---- tutor ----
class HistoryItem(BaseModel):
    role: Literal["student", "tutor"]
    text: str = Field(max_length=2000)


class PendingQuestion(BaseModel):
    lesson_id: str
    question_id: str


class TutorIn(BaseModel):
    student_id: str
    message: str = Field(min_length=1, max_length=500)
    language: Language
    class_level: int = Field(ge=1, le=5)
    subject: Subject | None = None
    lesson_id: str | None = None
    history: list[HistoryItem] = Field(default_factory=list, max_length=10)
    pending_question: PendingQuestion | None = None


class FollowUp(BaseModel):
    lesson_id: str
    question_id: str
    prompt: str


class VisualActivity(BaseModel):
    kind: Literal["counting", "number_line", "grouping"]
    items: int = Field(ge=1, le=100)
    emoji: str = Field(max_length=8)
    caption: str


class TutorEvaluation(BaseModel):
    correct: bool
    misconception: MisconceptionOut | None = None


class SourceRef(BaseModel):
    lesson_id: str
    title: str
    reference: str


class TutorResponse(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    language: Language
    explanation_type: ExplanationType
    follow_up_question: FollowUp | None = None
    quiz_question: Question | None = None
    visual_activity: VisualActivity | None = None
    recommendation: Recommendation | None = None
    evaluation: TutorEvaluation | None = None
    sources: list[SourceRef] = Field(default_factory=list)
    provider: str
    tools_used: list[str] = Field(default_factory=list)


# ---- teacher ----
class TeacherRegister(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=10, max_length=200)


class TeacherLogin(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(max_length=200)


class TeacherOut(BaseModel):
    id: int
    name: str
    email: str


class LoginOut(BaseModel):
    access_token: str
    teacher: TeacherOut


class ClassroomIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    class_level: int = Field(ge=1, le=5)


class ClassroomOut(BaseModel):
    id: int
    name: str
    class_level: int
    join_code: str
    student_count: int


class GroupIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    student_ids: list[str] = Field(default_factory=list)


class GroupPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=100)
    student_ids: list[str] | None = None


class GroupOut(BaseModel):
    id: int
    name: str
    student_ids: list[str]


class ClassStudent(BaseModel):
    id: str
    display_name: str
    avatar: str
    mastery: float
    lessons_completed: int
    last_activity: datetime | None


class ClassroomDetail(ClassroomOut):
    students: list[ClassStudent]
    groups: list[GroupOut]


class AssignmentIn(BaseModel):
    lesson_id: str
    group_id: int | None = None
    due_date: date | None = None


class AssignmentOut(BaseModel):
    id: int
    lesson_id: str
    title: str
    subject: str
    group_id: int | None
    due_date: date | None
    completed_count: int
    total_count: int


class SubjectStat(BaseModel):
    subject: str
    avg_mastery: float
    answered: int


class Gap(BaseModel):
    lesson_id: str
    question_id: str
    prompt: str
    attempts: int
    correct_rate: float


class MisconceptionCount(BaseModel):
    label: str
    count: int


class NeedsHelp(BaseModel):
    id: str
    display_name: str
    mastery: float


class ClassRecommendation(BaseModel):
    lesson_id: str
    title: str
    reason: str


class Analytics(BaseModel):
    has_data: bool
    subjects: list[SubjectStat]
    gaps: list[Gap]
    misconceptions: list[MisconceptionCount]
    students_needing_help: list[NeedsHelp]
    recommendations: list[ClassRecommendation]
