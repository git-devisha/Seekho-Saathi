import { evaluateAnswer } from './evaluate'
import type { TFn } from './i18n'
import type { Lesson, TutorResponse } from './schemas'

const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2))

/** Pick the cached lesson whose title/concepts overlap most with the question. */
export function bestLesson(message: string, lessons: Lesson[], preferred?: Lesson): Lesson | undefined {
  if (preferred) return preferred
  const m = words(message)
  let best: Lesson | undefined
  let score = 0
  for (const l of lessons) {
    const s = [...words([l.title, l.topic_key, ...l.concepts].join(' '))].filter((w) => m.has(w)).length
    if (s > score) [best, score] = [l, s]
  }
  return best ?? lessons[0]
}

/**
 * Deterministic tutor reply from cached lesson content, used when offline or when the
 * tutor API fails. Never pretends to be the AI tutor (provider: "offline").
 */
export function offlineTutorReply(opts: {
  message: string
  t: TFn
  lessons: Lesson[]
  lesson?: Lesson
  pending?: { lesson_id: string; question_id: string }
  turn: number
}): TutorResponse | null {
  const { t } = opts
  if (opts.pending) {
    const lesson = opts.lessons.find((l) => l.id === opts.pending!.lesson_id) ?? opts.lesson
    const q = lesson?.questions.find((x) => x.id === opts.pending!.question_id)
    if (lesson && q) {
      const ev = evaluateAnswer(q, opts.message)
      // Same shape as the server: praise/try-again + why or a hint. The bubble shows the misconception separately.
      const text = ev.correct ? `${t('feedback.correct')} ${q.explanation}` : `${t('feedback.tryAgain')} ${t('practice.hint')}: ${q.hint}`
      return {
        text,
        language: lesson.language,
        explanation_type: ev.correct ? 'feedback' : 'hint',
        follow_up_question: ev.correct ? null : { lesson_id: lesson.id, question_id: q.id, prompt: q.prompt },
        evaluation: ev,
        sources: [{ lesson_id: lesson.id, title: lesson.title, reference: lesson.source.reference }],
        provider: 'offline',
        tools_used: [],
      }
    }
  }
  const lesson = bestLesson(opts.message, opts.lessons, opts.lesson)
  if (!lesson) return null
  const q = lesson.questions.length ? lesson.questions[opts.turn % lesson.questions.length] : undefined
  const example = lesson.examples[opts.turn % Math.max(1, lesson.examples.length)]
  return {
    text: [lesson.explanation, example && `${t('lesson.example')}: ${example}`].filter(Boolean).join('\n\n'),
    language: lesson.language,
    explanation_type: 'fallback',
    follow_up_question: q ? { lesson_id: lesson.id, question_id: q.id, prompt: q.prompt } : null,
    sources: [{ lesson_id: lesson.id, title: lesson.title, reference: lesson.source.reference }],
    provider: 'offline',
    tools_used: [],
  }
}
