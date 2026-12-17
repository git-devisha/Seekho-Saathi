import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AppProviders } from '../AppProviders'
import { StudentLayout } from '../components/StudentLayout'
import { bundles, profiles, settings, type Profile } from '../lib/db'
import type { Language } from '../lib/languages'
import type { Lesson } from '../lib/schemas'

export function setOnline(v: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: v, configurable: true })
}

export function makeLesson(lang: Language, over: Partial<Lesson> = {}): Lesson {
  const hi = lang === 'hi'
  const kn = lang === 'kn'
  return {
    id: 'c3-math-addition-carry',
    class_level: 3,
    subject: 'math',
    topic_key: 'addition-with-carrying',
    title: hi ? 'हासिल वाला जोड़' : kn ? 'ಹಾಸಿಲು ಸಹಿತ ಕೂಡುವಿಕೆ' : 'Adding with carrying',
    language: lang,
    fallback_language: false,
    objectives: ['Add 2-digit numbers with carrying'],
    concepts: ['carry', 'addition'],
    explanation: hi ? 'जब इकाई का जोड़ दस से ज़्यादा हो, तो एक दहाई आगे ले जाओ।' : kn ? 'ಬಿಡಿಗಳ ಮೊತ್ತ ಹತ್ತಕ್ಕಿಂತ ಹೆಚ್ಚಾದರೆ ಒಂದು ಹತ್ತನ್ನು ಮುಂದೆ ಒಯ್ಯಿರಿ.' : 'When the ones add up to ten or more, carry one ten to the tens place.',
    examples: ['27 + 15 = 42'],
    activities: ['Use sticks in bundles of ten.'],
    questions: [
      {
        id: 'q1',
        type: 'number',
        prompt: '27 + 15 = ?',
        answer: '42',
        accepted_answers: ['೪೨', '४२'],
        explanation: '7 + 5 = 12, write 2 carry 1. 2 + 1 + 1 = 4.',
        hint: 'Add the ones first.',
        difficulty: 1,
        misconceptions: [{ wrong_answer: '32', label: 'forgot-to-carry', explanation: 'You forgot to carry the 1.' }],
      },
      {
        id: 'q2',
        type: 'mcq',
        prompt: '38 + 4 = ?',
        options: ['42', '312', '32'],
        answer: '42',
        explanation: '8 + 4 = 12.',
        hint: 'Count on from 38.',
        difficulty: 1,
        misconceptions: [],
      },
    ],
    source: { framework: 'NCERT', reference: 'Class 3 Maths', note: 'Original text' },
    teaches_language: null,
    ...over,
  }
}

export async function seedProfile(over: Partial<Profile> = {}) {
  const p: Profile = {
    id: '11111111-1111-4111-8111-111111111111',
    display_name: 'Mango',
    avatar: '🦁',
    class_level: 3,
    language: 'kn',
    created_at: new Date().toISOString(),
    ...over,
  }
  await profiles.put(p)
  await settings.set('currentProfile', p.id)
  for (const l of ['en', 'hi', 'kn'] as const) await bundles.put(3, l, { version: 'v1', lessons: [makeLesson(l)] })
  return p
}

/** Render inside the real providers + student layout at `path`. */
export function renderStudent(path: string, routes: { path: string; element: ReactNode }[]) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>WELCOME</p>} />
          <Route element={<StudentLayout />}>
            {routes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
          </Route>
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  )
}
