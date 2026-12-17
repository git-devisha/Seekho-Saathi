import { openDB, deleteDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Language } from './languages'
import type { Bundle, Subject } from './schemas'

export type Profile = {
  id: string
  display_name: string
  avatar: string
  class_level: number
  language: Language
  classroom_code?: string
  /** Set once the server has registered this profile. */
  device_token?: string
  /** Local edits not yet PATCHed to the server. */
  dirty?: boolean
  classroom_code_invalid?: boolean
  created_at: string
}

export type LessonProgress = {
  key: string // `${profile_id}:${lesson_id}`
  profile_id: string
  lesson_id: string
  title: string
  subject: Subject
  status: 'in_progress' | 'completed'
  answered: number
  correct: number
  /** Best stars (0–3) from a finished practice round. */
  stars: number
  last_activity: string
}

export type OutboxEvent = {
  event_id: string
  student_id: string
  type: 'lesson_started' | 'lesson_completed' | 'quiz_answer' | 'tutor_turn'
  lesson_id?: string
  question_id?: string
  answer?: string
  correct?: boolean
  occurred_at: string
}

export type PendingDelete = { id: string; token: string }

interface SeekhoDB extends DBSchema {
  profiles: { key: string; value: Profile }
  bundles: { key: string; value: Bundle & { key: string; fetched_at: string } }
  progress: { key: string; value: LessonProgress; indexes: { by_profile: string } }
  outbox: { key: string; value: OutboxEvent; indexes: { by_student: string } }
  settings: { key: string; value: unknown }
}

const DB_NAME = 'seekho-saathi'
let dbp: Promise<IDBPDatabase<SeekhoDB>> | null = null

export function db() {
  dbp ??= openDB<SeekhoDB>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('profiles', { keyPath: 'id' })
      d.createObjectStore('bundles', { keyPath: 'key' })
      d.createObjectStore('progress', { keyPath: 'key' }).createIndex('by_profile', 'profile_id')
      d.createObjectStore('outbox', { keyPath: 'event_id' }).createIndex('by_student', 'student_id')
      d.createObjectStore('settings')
    },
  })
  return dbp
}

/** Wipe every local byte (settings → "clear all data"). */
export async function clearAllLocalData() {
  if (dbp) (await dbp).close()
  dbp = null
  await deleteDB(DB_NAME)
}

// ---- profiles ----
export const profiles = {
  all: async () => (await (await db()).getAll('profiles')).sort((a, b) => a.created_at.localeCompare(b.created_at)),
  get: async (id: string) => (await db()).get('profiles', id),
  put: async (p: Profile) => void (await (await db()).put('profiles', p)),
  async update(id: string, patch: Partial<Profile>) {
    const p = await profiles.get(id)
    if (!p) return undefined
    const next = { ...p, ...patch }
    await profiles.put(next)
    return next
  },
  /** Removes the profile plus its progress and queued events. */
  async remove(id: string) {
    const d = await db()
    const tx = d.transaction(['profiles', 'progress', 'outbox'], 'readwrite')
    await tx.objectStore('profiles').delete(id)
    for (const k of await tx.objectStore('progress').index('by_profile').getAllKeys(id)) await tx.objectStore('progress').delete(k)
    for (const k of await tx.objectStore('outbox').index('by_student').getAllKeys(id)) await tx.objectStore('outbox').delete(k)
    await tx.done
  },
}

// ---- settings ----
export const settings = {
  get: async <T>(key: string, fallback: T): Promise<T> => ((await (await db()).get('settings', key)) as T | undefined) ?? fallback,
  set: async (key: string, value: unknown) => void (await (await db()).put('settings', value, key)),
}

// ---- lesson bundles ----
const bundleKey = (cls: number, lang: Language) => `${cls}-${lang}`
export const bundles = {
  get: async (cls: number, lang: Language) => (await db()).get('bundles', bundleKey(cls, lang)),
  put: async (cls: number, lang: Language, b: Bundle) =>
    void (await (await db()).put('bundles', { ...b, key: bundleKey(cls, lang), fetched_at: new Date().toISOString() })),
  all: async () => (await db()).getAll('bundles'),
}

// ---- progress ----
export const progress = {
  forProfile: async (profileId: string) => (await db()).getAllFromIndex('progress', 'by_profile', profileId),
  get: async (profileId: string, lessonId: string) => (await db()).get('progress', `${profileId}:${lessonId}`),
  put: async (p: LessonProgress) => void (await (await db()).put('progress', p)),
}

// ---- outbox ----
export const outbox = {
  add: async (e: OutboxEvent) => void (await (await db()).put('outbox', e)),
  forStudent: async (sid: string) => (await db()).getAllFromIndex('outbox', 'by_student', sid),
  count: async () => (await db()).count('outbox'),
  async remove(ids: string[]) {
    const tx = (await db()).transaction('outbox', 'readwrite')
    await Promise.all(ids.map((id) => tx.store.delete(id)))
    await tx.done
  },
}
