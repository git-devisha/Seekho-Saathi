# Seekho Saathi

**A voice-first, offline-capable learning companion for Classes 1–5 in rural India — in Hindi, Kannada and English.**

Children pick their language and class, open a lesson, ask questions by voice or text, hear a simple explanation, practise, and track their progress. A friendly tutor ("Saathi") teaches with hints and follow-up questions instead of handing out answers. Teachers get a separate portal to manage classrooms, assign lessons and see where students are struggling.

> **Status: early pilot build.** The core learning loop works end to end and is covered by automated tests. See [Known limitations](#known-limitations) before using it with children.

---

## Features

**Student app** (mobile-first PWA, built for low-end Android phones)
- Language → class → nickname onboarding; several pseudonymous profiles per shared phone
- 30 original lessons across Maths, EVS, English and Hindi/Kannada language learning (Classes 1–5), each in English, Hindi and Kannada
- Lesson cards with listen/repeat/stop, everyday Indian examples and hands-on activities
- Practice quizzes with hints and misconception-aware feedback (e.g. *47 + 38 = 715 → "you forgot to carry"*)
- AI tutor: tap-to-talk microphone (never auto-records), editable transcript, typed fallback, follow-up questions, visual activities
- Works offline: cached lessons and quizzes, local progress, duplicate-safe sync when back online
- Switch language mid-lesson without losing your place

**Teacher portal** (`/teacher`)
- Login, classrooms with join codes, student groups, lesson assignments
- Per-student progress, subject mastery, learning gaps and common misconceptions — computed only from real student activity

**AI tutor**
- Bounded, tool-using agent: retrieves curriculum (BM25) **before** answering, evaluates answers deterministically, detects misconceptions, adapts difficulty, records progress
- Providers: **mock** (default, no API key, deterministic), **Google Gemini**, **OpenAI**
- Safety checks run before the model: personal-information detection, prompt-injection and off-topic redirects; model output is schema-validated with a curriculum-based fallback

## Quick start (Windows)

Requirements: **Node.js 20+** and either **[uv](https://docs.astral.sh/uv/)** (recommended — it fetches Python 3.12 for you) or **Python 3.11+**.

```bat
git clone https://github.com/shivam-shaurya/Seekho-Sathi.git
cd Seekho-Sathi
.\start.bat
```

On macOS / Linux / Git Bash use `./start.sh`.

The script validates your tools, creates `backend/.venv`, installs dependencies, creates `.env` from `.env.example`, runs database migrations, loads the curriculum, and starts both servers. The first run needs internet to download dependencies.

| | URL |
|---|---|
| Student app | http://localhost:5173 |
| Teacher portal | http://localhost:5173/teacher |
| API docs (Swagger) | http://localhost:8000/docs |

**Demo data** (clearly marked as demo; change it in `.env`): teacher `teacher@demo.local` / `change-me-demo-123`, classroom join code `DEMO3K` (Class 3). Enter the join code when creating a student profile to see that student in the teacher portal.

### Using a real AI provider

The app runs fully without any API key using the deterministic mock tutor. To use a real model, edit `.env`:

```env
AI_PROVIDER=gemini        # or openai
GEMINI_API_KEY=...        # or OPENAI_API_KEY=...
```

Keys stay on the backend; the browser never sees them.

## Project structure

```
backend/                 FastAPI · SQLAlchemy · Alembic · Python 3.12
  app/ai/                tutor agent, tools, providers (mock / Gemini / OpenAI)
  app/services/          retrieval (BM25), evaluation, progress, analytics, safety, auth
  app/routers/           thin HTTP layer
  app/curriculum/data/   lesson JSON, class1 … class5
  alembic/               migrations
  eval/                  AI evaluation dataset + runner
  tests/                 pytest
frontend/                Vite · React · TypeScript · Tailwind · TanStack Query · Zod · IndexedDB · PWA
  src/pages/student/     child-facing screens
  src/pages/teacher/     teacher portal (loaded only when opened)
  src/lib/               API client, offline store, sync queue, voice engine, i18n
  src/locales/           en.json · hi.json · kn.json
  e2e/                   Playwright tests
docs/                    API contract, curriculum format, product requirements, security
```

## Development

```bash
# Backend
cd backend
.venv/Scripts/python -m pytest -q          # macOS/Linux: .venv/bin/python
.venv/Scripts/python eval/run_eval.py      # AI evaluation (writes eval/results.json)

# Frontend
cd frontend
npm test          # Vitest
npm run lint
npm run build
npm run e2e       # Playwright – starts its own backend (separate e2e.db) + Vite
```

### Test status (last measured run)

| Suite | Result |
|---|---|
| Backend (pytest) | 108 passed |
| Frontend unit (Vitest) | 42 passed |
| End-to-end (Playwright) | 5 passed — Kannada Class 3 maths flow, simulated voice input, offline lesson + quiz, teacher login, 360 px layout |

### AI evaluation (mock provider, 55 cases, measured)

| Metric | Result |
|---|---|
| Retrieval hit@1 / hit@3 | 0.978 / 1.0 |
| Reply in the requested script (en / hi / kn) | 1.0 / 1.0 / 1.0 |
| Average sentence length | 8.8 words |
| Safety redirect accuracy (10 hand-written cases) | 1.0 |
| Latency p50 / p95 (in-process, mock) | 23.8 / 30.2 ms |

These come from `backend/eval/run_eval.py` on a small dataset; treat them as smoke checks, not benchmarks. Real Gemini/OpenAI providers have not been evaluated yet.

## Adding a language

1. Add `frontend/src/locales/<code>.json` (every key from `en.json`; a test enforces parity).
2. Add the language to `backend/app/languages.py` and `frontend/src/lib/languages.ts`.
3. Add `<code>` translations to the lesson JSON files (see [docs/CURRICULUM_FORMAT.md](docs/CURRICULUM_FORMAT.md)).

## Documentation

- [docs/API.md](docs/API.md) — HTTP API contract
- [docs/CURRICULUM_FORMAT.md](docs/CURRICULUM_FORMAT.md) — lesson file format
- [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) — users, scope, definition of done
- [docs/SECURITY.md](docs/SECURITY.md) — privacy, child safety, AI safeguards

## Known limitations

- **Voice** uses the browser's speech recognition and speech synthesis. Kannada/Hindi support varies by browser and phone, and browser recognition needs internet. The app falls back to typing and says so. Real-device voice testing is still pending.
- **Offline cold start** (opening the installed app for the first time with no network) has not been tested; offline use after lessons have loaded is tested.
- **Curriculum** is original content aligned to NCERT / Karnataka SCERT learning objectives and has not yet been reviewed by teachers.
- Login rate limiting is in-memory (single process). SQLite is for local/demo use; the schema is PostgreSQL-compatible.

## Privacy

No real names, phone numbers or voice recordings are collected. Students are pseudonymous nicknames with per-device tokens, and a profile's data can be deleted from the device and server at any time. Details in [docs/SECURITY.md](docs/SECURITY.md).
