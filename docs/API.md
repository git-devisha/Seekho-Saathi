# Seekho Saathi API contract

Base: `http://localhost:8000/api` (Vite dev server proxies `/api` → `:8000`). JSON everywhere. Errors: `{"error": {"code": str, "message": str}}` with proper HTTP status.

Enums
- `Language` = `"en" | "hi" | "kn"`
- `Subject` = `"math" | "evs" | "english" | "language"` (`language` = regional-language learning; lesson has `teaches_language: "hi"|"kn"`)
- `ClassLevel` = `1..5`

## Auth models
- **Student (pseudonymous)**: device creates profile, server returns `device_token` once. Every student-scoped call sends header `X-Device-Token`. Server stores only a hash. Token must match the `student_id` in the path/body, else 403.
- **Teacher**: `POST /teacher/login` → bearer JWT (HS256, `SECRET_KEY` env, 8h). Header `Authorization: Bearer <t>`. A teacher can only touch own classrooms (else 404).

## Meta
- `GET /health` → `{status:"ok", ai_provider:"mock"|"gemini"|"openai", db:"ok", curriculum_lessons:int}`
- `GET /meta/languages` → `[{code, name, native_name, stt_locale:"hi-IN"|"kn-IN"|"en-IN", tts_locale, script:"Latin"|"Devanagari"|"Kannada"}]`

## Curriculum (public, read-only)
- `GET /curriculum/subjects?class_level=3&language=kn` → `[{subject, title, lesson_count}]`
- `GET /curriculum/lessons?class_level=3&subject=math&language=kn` → `[LessonSummary]`
- `GET /curriculum/lessons/{lesson_id}?language=kn` → `Lesson`
- `GET /curriculum/bundle?class_level=3&language=kn` → `{version:str, lessons:[Lesson]}` (for offline caching; `version` = hash of content)

`LessonSummary = {id, class_level, subject, topic_key, title, language, fallback_language:bool}`

`Lesson = LessonSummary & {objectives:[str], concepts:[str], explanation:str, examples:[str], activities:[str], questions:[Question], source:{framework, reference, note}, teaches_language?:"hi"|"kn"}`
If the requested language translation is missing → English content with `fallback_language:true`.

`Question = {id, type:"mcq"|"number"|"text", prompt, options?:[str], answer:str, accepted_answers?:[str], explanation, hint, difficulty:1|2|3, misconceptions?:[{wrong_answer, label, explanation}]}`

## Students
- `POST /students` body `{id:uuid, display_name:str(1-30, nickname only), avatar:str, class_level, language, classroom_code?:str}` → `{student:Student, device_token:str}` (201). Repeating with same id requires token → 409 if already exists without valid token; with a valid `X-Device-Token` → 200, profile updated, same token returned. Unknown `classroom_code` → 404 `invalid_classroom_code`.
- `GET /students/{id}` → `Student = {id, display_name, avatar, class_level, language, classroom_id?:int|null}`
- `PATCH /students/{id}` body subset of `{display_name, avatar, class_level, language, classroom_code}` (`classroom_code: ""` leaves the classroom)
- `DELETE /students/{id}` → 204, deletes profile + all events/progress (privacy).
- `GET /students/{id}/progress` → `{lessons:[{lesson_id, title, subject, status:"not_started"|"in_progress"|"completed", attempts, correct, answered, mastery:0..1, last_activity}], subjects:[{subject, mastery, lessons_completed}], recommendations:[Recommendation]}`
- `GET /students/{id}/assignments` → `[{id, lesson_id, title, subject, due_date?, completed:bool}]`

`Recommendation = {lesson_id, title, reason_code:"continue"|"review_gap"|"next_topic"|"assigned", reason:str}`

## Quiz & sync
- `POST /quiz/evaluate` body `{student_id, lesson_id, question_id, answer:str, language}` → `Evaluation = {correct:bool, feedback:str, explanation:str, hint?:str, misconception?:{label, explanation}}`. Deterministic, no LLM. Same algorithm is mirrored in the frontend for offline use (normalise: trim, lowercase, collapse spaces, convert Devanagari/Kannada digits to ASCII, strip trailing Unicode punctuation (`\p{P}`, e.g. `. ! ? । ॥ ,`) and spaces repeatedly, accept `accepted_answers`).
- `POST /sync/events` body `{student_id, events:[{event_id:uuid, type:"lesson_started"|"lesson_completed"|"quiz_answer"|"tutor_turn", lesson_id?, question_id?, answer?, correct?:bool, occurred_at:iso8601}]}` (max 200) → `{accepted:[event_id], duplicates:[event_id], rejected:[{event_id, reason}]}`. Idempotent on `event_id`. Progress is recomputed from events. A `quiz_answer` with `answer` is re-graded on the server (client `correct` is only used when `answer` is absent). Reject reasons: `unknown_lesson`, `unknown_question`, `lesson_id_required`, `question_id_required`, `answer_or_correct_required`. `tutor_turn` events never store text.

## Tutor
- `POST /tutor/message` body
  `{student_id, message:str(1-500), language, class_level, subject?, lesson_id?, history:[{role:"student"|"tutor", text}] (≤10), pending_question?:{lesson_id, question_id}}`
  → `TutorResponse`:
  ```
  {text, language, explanation_type:"concept"|"example"|"hint"|"feedback"|"simplified"|"question"|"redirect"|"fallback",
   follow_up_question?:{lesson_id, question_id, prompt},
   quiz_question?:Question,
   visual_activity?:{kind:"counting"|"number_line"|"grouping", items:int, emoji:str, caption:str},
   recommendation?:Recommendation,
   evaluation?:{correct, misconception?:{label, explanation}},
   sources:[{lesson_id, title, reference}],
   provider:str, tools_used:[str]}
  ```
  If `pending_question` is set, the message is treated as the answer to it (evaluate → feedback/hint → reassess).
  Safety: PII (phone numbers, addresses, etc.) or off-topic/injection → `explanation_type:"redirect"`, nothing stored.
  Optional fields that are `null` are omitted from the JSON.

## Teacher
- `POST /teacher/register` `{name, email, password(≥10)}` → 201 (disabled unless `ALLOW_TEACHER_SIGNUP=true`; otherwise 403 `signup_disabled`)
- `POST /teacher/login` `{email, password}` → `{access_token, teacher:{id,name,email}}`; 401 on failure (generic message, rate-limited 5/min per email; 6th attempt within a minute → 429 `rate_limited`).
- `GET /teacher/me`
- `GET /teacher/classrooms` · `POST /teacher/classrooms {name, class_level}` → `Classroom = {id, name, class_level, join_code, student_count}`
- `GET /teacher/classrooms/{id}` → `Classroom & {students:[{id, display_name, avatar, mastery, lessons_completed, last_activity}], groups:[Group]}`
- `POST /teacher/classrooms/{id}/groups {name, student_ids:[uuid]}` · `PUT /teacher/groups/{gid} {name?, student_ids?}` · `DELETE /teacher/groups/{gid}`
  `Group = {id, name, student_ids}`
- `GET|POST /teacher/classrooms/{id}/assignments` body `{lesson_id, group_id?:int, due_date?:date}` → `Assignment = {id, lesson_id, title, subject, group_id, due_date, completed_count, total_count}` · `DELETE /teacher/assignments/{aid}`
- `GET /teacher/classrooms/{id}/analytics` → `{has_data:bool, subjects:[{subject, avg_mastery, answered}], gaps:[{lesson_id, question_id, prompt, attempts, correct_rate}], misconceptions:[{label, count}], students_needing_help:[{id, display_name, mastery}], recommendations:[{lesson_id, title, reason}]}`
  Computed only from real recorded events; `has_data:false` when none.
- `GET /teacher/students/{sid}/progress` → same shape as student progress (only if student in teacher's classroom).
