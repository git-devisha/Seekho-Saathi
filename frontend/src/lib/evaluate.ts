import type { Question } from './schemas'

/** Mirrors backend/app/services/evaluation.py exactly — keep them in step. */
export function normalize(text: string): string {
  const ascii = text.replace(/[०-९೦-೯]/g, (ch) => {
    const c = ch.charCodeAt(0)
    return String(c >= 0x0ce6 ? c - 0x0ce6 : c - 0x0966)
  })
  // Trailing punctuation never matters for sentence answers: "I am fine, thank you." == "i am fine, thank you"
  return ascii.toLowerCase().replace(/[\s.!?।॥,;:]+$/u, '').trim().replace(/\s+/g, ' ')
}

export type LocalEvaluation = {
  correct: boolean
  misconception?: { label: string; explanation: string }
}

export function evaluateAnswer(q: Question, answer: string): LocalEvaluation {
  const given = normalize(answer)
  const accepted = new Set([q.answer, ...(q.accepted_answers ?? [])].map(normalize))
  if (accepted.has(given)) return { correct: true }
  const m = (q.misconceptions ?? []).find((m) => normalize(m.wrong_answer) === given)
  return m ? { correct: false, misconception: { label: m.label, explanation: m.explanation } } : { correct: false }
}

/** 3 stars ≥ 90 %, 2 ≥ 60 %, 1 for finishing. */
export function starsFor(correct: number, total: number) {
  if (!total) return 0
  const r = correct / total
  return r >= 0.9 ? 3 : r >= 0.6 ? 2 : 1
}
