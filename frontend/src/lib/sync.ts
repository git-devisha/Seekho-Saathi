import { api, ApiError } from './api'
import { outbox, profiles, settings, type OutboxEvent, type PendingDelete, type Profile } from './db'

export const BATCH_SIZE = 200
const MAX_BACKOFF_MS = 60_000
const INTERVAL_MS = 30_000

type NewEvent = Omit<OutboxEvent, 'event_id' | 'student_id' | 'occurred_at'>

/** Queue a learning event locally; it is sent whenever we are online. */
export async function queueEvent(studentId: string, e: NewEvent) {
  await outbox.add({ ...e, event_id: crypto.randomUUID(), student_id: studentId, occurred_at: new Date().toISOString() })
  void requestSync()
}

async function register(p: Profile): Promise<Profile | undefined> {
  try {
    const res = await api.createStudent({
      id: p.id,
      display_name: p.display_name,
      avatar: p.avatar,
      class_level: p.class_level,
      language: p.language,
      ...(p.classroom_code ? { classroom_code: p.classroom_code } : {}),
    })
    return profiles.update(p.id, { device_token: res.device_token, dirty: false })
  } catch (e) {
    if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) throw e
    // A bad classroom code must not block the child: register without it and tell them.
    if (p.classroom_code && e.status !== 409) {
      const next = await profiles.update(p.id, { classroom_code: undefined, classroom_code_invalid: true })
      return next && register(next)
    }
    console.warn('Profile registration rejected', e)
    return undefined
  }
}

async function pushEvents(p: Profile & { device_token: string }) {
  let sent = 0
  for (;;) {
    const events = (await outbox.forStudent(p.id)).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)).slice(0, BATCH_SIZE)
    if (!events.length) return sent
    const payload = events.map(({ student_id: _sid, ...rest }) => rest)
    const res = await api.syncEvents(p.id, p.device_token, payload)
    // Accepted and duplicates are both safely stored server-side; rejected ones will never succeed.
    const done = [...res.accepted, ...res.duplicates, ...res.rejected.map((r) => r.event_id)]
    if (res.rejected.length) console.warn('Sync rejected events', res.rejected)
    await outbox.remove(done)
    sent += res.accepted.length
    if (!done.length) return sent // server acknowledged nothing — stop rather than loop forever
  }
}

/** One full sync pass. Throws on network/server failure so the scheduler can back off. */
export async function syncOnce(): Promise<{ sent: number }> {
  const deletes = await settings.get<PendingDelete[]>('pendingDeletes', [])
  for (const d of deletes) {
    try {
      await api.deleteStudent(d.id, d.token)
    } catch (e) {
      if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) throw e
    }
    const left = (await settings.get<PendingDelete[]>('pendingDeletes', [])).filter((x) => x.id !== d.id)
    await settings.set('pendingDeletes', left)
  }

  let sent = 0
  for (let p of await profiles.all()) {
    if (!p.device_token) {
      const r = await register(p)
      if (!r?.device_token) continue
      p = r
    }
    const token = p.device_token!
    if (p.dirty) {
      await api.patchStudent(p.id, token, {
        display_name: p.display_name,
        avatar: p.avatar,
        class_level: p.class_level,
        language: p.language,
      })
      await profiles.update(p.id, { dirty: false })
    }
    sent += await pushEvents({ ...p, device_token: token })
  }
  return { sent }
}

// ---- scheduler: single-flight, exponential backoff ----
let running: Promise<void> | null = null
let attempt = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined

export function backoffDelay(n: number) {
  return Math.min(MAX_BACKOFF_MS, 1000 * 2 ** n)
}

export function requestSync(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve()
  running ??= (async () => {
    try {
      await syncOnce()
      attempt = 0
      clearTimeout(retryTimer)
    } catch {
      clearTimeout(retryTimer)
      retryTimer = setTimeout(() => void requestSync(), backoffDelay(attempt))
      attempt++
    } finally {
      running = null
    }
  })()
  return running
}

/** Call once at app start. Returns a cleanup function. */
export function startSync() {
  const onOnline = () => {
    attempt = 0
    void requestSync()
  }
  window.addEventListener('online', onOnline)
  const iv = setInterval(() => void requestSync(), INTERVAL_MS)
  void requestSync()
  return () => {
    window.removeEventListener('online', onOnline)
    clearInterval(iv)
    clearTimeout(retryTimer)
  }
}
