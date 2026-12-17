import { progress, type LessonProgress } from './db'
import type { Lesson } from './schemas'
import { queueEvent } from './sync'

async function upsert(profileId: string, lesson: Lesson, patch: (p: LessonProgress) => Partial<LessonProgress>) {
  const prev: LessonProgress = (await progress.get(profileId, lesson.id)) ?? {
    key: `${profileId}:${lesson.id}`,
    profile_id: profileId,
    lesson_id: lesson.id,
    title: lesson.title,
    subject: lesson.subject,
    status: 'in_progress',
    answered: 0,
    correct: 0,
    stars: 0,
    last_activity: '',
  }
  const next = { ...prev, title: lesson.title, ...patch(prev), last_activity: new Date().toISOString() }
  await progress.put(next)
  return next
}

/** Local progress + queued events. Everything works offline; sync sends events later. */
export async function startLesson(profileId: string, lesson: Lesson) {
  const existing = await progress.get(profileId, lesson.id)
  if (existing) return existing
  await queueEvent(profileId, { type: 'lesson_started', lesson_id: lesson.id })
  return upsert(profileId, lesson, () => ({}))
}

export async function recordAnswer(profileId: string, lesson: Lesson, questionId: string, answer: string, correct: boolean) {
  await queueEvent(profileId, { type: 'quiz_answer', lesson_id: lesson.id, question_id: questionId, answer, correct })
  return upsert(profileId, lesson, (p) => ({ answered: p.answered + 1, correct: p.correct + (correct ? 1 : 0) }))
}

export async function completeLesson(profileId: string, lesson: Lesson, stars: number) {
  await queueEvent(profileId, { type: 'lesson_completed', lesson_id: lesson.id })
  return upsert(profileId, lesson, (p) => ({ status: 'completed', stars: Math.max(p.stars, stars) }))
}

export async function recordTutorTurn(profileId: string, lessonId?: string) {
  await queueEvent(profileId, { type: 'tutor_turn', ...(lessonId ? { lesson_id: lessonId } : {}) })
}

/** Offline "continue" pick: the most recent unfinished lesson, else the first one not yet completed. */
export function nextLesson(lessons: Lesson[], done: LessonProgress[]): { lesson: Lesson; reason: 'continue' | 'next_topic' } | undefined {
  const byId = new Map(done.map((p) => [p.lesson_id, p]))
  const open = done
    .filter((p) => p.status === 'in_progress')
    .sort((a, b) => b.last_activity.localeCompare(a.last_activity))
    .map((p) => lessons.find((l) => l.id === p.lesson_id))
    .find(Boolean)
  if (open) return { lesson: open, reason: 'continue' }
  const fresh = lessons.find((l) => byId.get(l.id)?.status !== 'completed')
  return fresh ? { lesson: fresh, reason: 'next_topic' } : undefined
}
