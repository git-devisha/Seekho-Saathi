import { defineConfig, devices } from '@playwright/test'

const win = process.platform === 'win32'
const py = win ? '.venv\\Scripts\\python' : '.venv/bin/python'

// Demo teacher used by the teacher e2e test (created by `python -m app.seed`).
export const TEACHER_EMAIL = process.env.E2E_TEACHER_EMAIL ?? 'teacher@demo.local'
export const TEACHER_PASSWORD = process.env.E2E_TEACHER_PASSWORD ?? 'change-me-demo-123'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    // Real browsers expose speechSynthesis; force a stable locale.
    locale: 'en-IN',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Separate SQLite file so e2e runs never touch the dev database.
      command: `${py} -m alembic upgrade head && ${py} -m app.seed && ${py} -m uvicorn app.main:app --host 127.0.0.1 --port 8000`,
      cwd: '../backend',
      url: 'http://127.0.0.1:8000/api/health',
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        DATABASE_URL: 'sqlite:///./data/e2e.db',
        AI_PROVIDER: 'mock',
        DEMO_TEACHER_EMAIL: TEACHER_EMAIL,
        DEMO_TEACHER_PASSWORD: TEACHER_PASSWORD,
      },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
})
