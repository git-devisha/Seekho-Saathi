# Seekho Saathi — Product requirements

## Who it is for
- **Students**, Classes 1–5 (age 6–11), rural India. Often limited reading ability, not comfortable in English, first-time app users, sharing a low-end Android phone, with intermittent internet.
- **Teachers** in the same schools who assign work and need to see who is struggling with what.

## Core journey (student)
Open app → choose language → choose class → pick an activity → ask by voice or text → hear/read an explanation → practise → see progress.

The app should feel like a patient personal teacher ("Saathi" = companion), not a chatbot or an LMS.

## Scope of the first release
| Area | In scope |
|---|---|
| Languages | Hindi, Kannada, English (UI, curriculum, tutor, speech where the device supports it). Architecture ready for Telugu, Tamil, Bengali, Marathi, Gujarati. |
| Students | Pseudonymous local profiles (nickname + avatar), several per device, class 1–5, optional classroom join code. No phone number, no real name required. |
| Learning | Subject → lesson (objectives, explanation, everyday examples, activity) → practice quiz with hints and misconception feedback → stars/progress. |
| AI tutor | Curriculum-grounded, tool-using tutor that teaches rather than tells; asks follow-up questions; adapts difficulty; works in a deterministic mock mode without any API key. |
| Voice | Explicit tap-to-talk, editable transcript, listen/repeat/stop, speech speed; honest fallback to text where a language isn't supported by the device. |
| Offline | PWA. Cached lessons and quizzes work offline; progress is stored locally and synced later without duplicates. AI tutor and cloud speech are clearly marked as needing internet; offline, the tutor falls back to cached lesson explanations. |
| Teachers | Login, classrooms with join codes, groups, lesson assignments, per-student progress, subject mastery, learning gaps, misconceptions, recommendations — computed only from real activity. |

## Definition of done
A child selects Kannada → Class 3 → Mathematics lesson; asks a question by microphone (where Kannada speech recognition is available) or text; gets a curriculum-grounded, age-appropriate explanation they can listen to; answers the tutor's follow-up; receives feedback and a hint if needed; completes practice; progress survives closing and reopening the app; cached lessons and quizzes work offline; a teacher sees that student's activity in the portal.

## Out of scope (for now)
Native Android app, cloud speech providers (interface exists, no adapter), vector search (BM25 first; add only if evaluation shows a gain), parent accounts, content authoring UI, Postgres deployment scripts.

## Non-goals / principles
- No fabricated metrics, analytics or "AI accuracy" numbers.
- No raw audio storage. No automatic recording.
- Child-facing UI stays simple even when teacher features grow.
