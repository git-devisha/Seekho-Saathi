# Security, privacy and child safety

## Data we collect (and don't)
| Data | Where | Why |
|---|---|---|
| Nickname, avatar, class, language | device (IndexedDB) + server | personalise lessons |
| Learning events (lesson started/completed, quiz answers, tutor turns: lesson/question ids + answer) | device outbox → server | progress, teacher analytics |
| Teacher name, email, scrypt password hash | server | teacher login |

Not collected: real names (UI asks for a nickname), phone numbers, location, voice recordings. Speech recognition runs in the browser; no audio is sent to or stored by our backend. Note: some browsers (e.g. Chrome) send audio to their own speech service when using browser speech recognition — the app tells the user the microphone needs internet.

## Student identity
- Profiles are pseudonymous UUIDs created on the device.
- On registration the server issues a random `device_token`; only its hash is stored. Every student-scoped request must present the token for that student id (403 otherwise).
- "Delete my data" removes the profile, events and progress on the device and the server.

## Teacher access
- scrypt password hashing (stdlib), generic login errors, in-memory rate limit (5 attempts / minute / email).
- HS256 JWT, 8h expiry, `SECRET_KEY` from env (auto-generated per install in dev, never committed).
- Role boundary: teachers only see classrooms they own and students in those classrooms (404 otherwise).
- Self-signup disabled by default (`ALLOW_TEACHER_SIGNUP`).

## AI safety (not prompt-only)
1. **Input checks before the model**: length limit, PII detection (phone, email, Aadhaar-like numbers, address cues), prompt-injection cues, off-topic/unsafe content → gentle redirect in the child's language; the message content is not stored.
2. **Bounded agent**: fixed tool allow-list with pydantic-validated arguments, max 4 steps, no code execution, no free-form DB access. `student_id` is injected by the server, never taken from model output.
3. **Grounding**: curriculum is retrieved before academic answers; responses carry source references.
4. **Output validation**: model output must validate against the `TutorResponse` schema; otherwise a deterministic curriculum-based fallback is returned.
5. **Secrets**: API keys exist only in backend env; the frontend never sees them.

## Input validation
All request bodies are pydantic models with length/enum/range constraints; frontend validates responses with zod.

## Known limitations
- In-memory rate limiting resets on restart and is per-process.
- SQLite file is unencrypted at rest; use disk encryption / Postgres with proper access control for real deployments.
- Device tokens live in IndexedDB on a shared phone; anyone with the phone can open any local profile (by design for shared devices — no PII is stored).
