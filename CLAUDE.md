# Seekho Saathi — project conventions

Voice-first, offline-capable learning companion for Classes 1–5 (rural India). Languages: `en`, `hi`, `kn`.

## Layout
- `backend/` — FastAPI + SQLAlchemy + Alembic, Python 3.12 (`backend/.venv`, created via `uv` or `py -3.12`).
- `frontend/` — Vite + React + TS (strict) + Tailwind v4 + React Router + TanStack Query + Zod + `idb` + `vite-plugin-pwa`.
- `backend/app/curriculum/data/class{N}/{subject}.json` — curriculum content (original text, NCERT/SCERT-aligned objectives).
- `docs/API.md` is the single source of truth for the HTTP contract. Change it first, then both sides.
- `archive/` — old Next.js prototype, not part of the product.

## Rules
- Keep logic out of route handlers and React components: backend `services/`, frontend `src/lib/`.
- Translations live only in `frontend/src/locales/{lang}.json`; never inline UI strings.
- Adding a language = add locale file + entry in `backend/app/languages.py` + curriculum translations. Never claim support that isn't tested.
- AI keys only in backend env. Mock provider is the default and must always work offline.
- Tools in the agent receive `student_id` from the server context, never from the model.
- No fabricated analytics/eval numbers. Demo seed data is flagged `is_demo`.
- Never auto-start the microphone. Never store audio.

## Commands
- Backend tests: `cd backend && .venv/Scripts/python -m pytest -q`
- Frontend tests: `cd frontend && npm test` · e2e: `npm run e2e`
- Run everything: `start.bat` (Windows) / `./start.sh`
