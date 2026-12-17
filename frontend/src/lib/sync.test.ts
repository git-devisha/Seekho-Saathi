import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setOnline } from '../test/utils'
import { clearAllLocalData, outbox, profiles, type Profile } from './db'
import { backoffDelay, queueEvent, syncOnce } from './sync'

const SID = '22222222-2222-4222-8222-222222222222'
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

type Call = { url: string; body: { events?: { event_id: string }[] } & Record<string, unknown>; headers: Record<string, string> }
let calls: Call[]
let handler: (c: Call) => Response | Promise<Response>

beforeEach(async () => {
  await clearAllLocalData()
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const c = { url, body: init.body ? JSON.parse(String(init.body)) : {}, headers: init.headers as Record<string, string> }
      calls.push(c)
      return handler(c)
    }),
  )
  // queueEvent kicks off a background sync when online; keep tests deterministic.
  setOnline(false)
})
afterEach(() => {
  vi.unstubAllGlobals()
  setOnline(true)
})

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: SID,
  display_name: 'Mango',
  avatar: '🦁',
  class_level: 3,
  language: 'kn',
  device_token: 'tok',
  created_at: new Date().toISOString(),
  ...over,
})

const ackAll = (c: Call) => json({ accepted: c.body.events!.map((e) => e.event_id), duplicates: [], rejected: [] })

describe('sync outbox', () => {
  it('sends queued events with the device token and empties the outbox', async () => {
    await profiles.put(profile())
    await queueEvent(SID, { type: 'quiz_answer', lesson_id: 'l1', question_id: 'q1', answer: '42', correct: true })
    await queueEvent(SID, { type: 'lesson_completed', lesson_id: 'l1' })
    handler = ackAll
    expect(await syncOnce()).toEqual({ sent: 2 })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('/api/sync/events')
    expect(calls[0].headers['X-Device-Token']).toBe('tok')
    expect(calls[0].body.student_id).toBe(SID)
    const ids = calls[0].body.events!.map((e) => e.event_id)
    expect(new Set(ids).size).toBe(2)
    expect(calls[0].body.events![0]).not.toHaveProperty('student_id')
    expect(await outbox.count()).toBe(0)
  })

  it('keeps events when the network fails, then delivers them on retry', async () => {
    await profiles.put(profile())
    await queueEvent(SID, { type: 'lesson_started', lesson_id: 'l1' })
    handler = () => Promise.reject(new TypeError('Failed to fetch'))
    await expect(syncOnce()).rejects.toMatchObject({ status: 0 })
    expect(await outbox.count()).toBe(1)

    handler = () => json({ error: { code: 'server', message: 'boom' } }, 503)
    await expect(syncOnce()).rejects.toMatchObject({ status: 503 })
    expect(await outbox.count()).toBe(1)

    handler = ackAll
    await syncOnce()
    expect(await outbox.count()).toBe(0)
  })

  it('is duplicate-safe: server duplicates are cleared, the same event_id is resent after a lost ack', async () => {
    await profiles.put(profile())
    await queueEvent(SID, { type: 'lesson_started', lesson_id: 'l1' })
    const [ev] = await outbox.forStudent(SID)
    // First attempt reaches the server but the response is lost.
    handler = () => Promise.reject(new TypeError('connection reset'))
    await expect(syncOnce()).rejects.toBeTruthy()
    // Retry sends the very same event_id; server says it already has it.
    handler = (c) => json({ accepted: [], duplicates: c.body.events!.map((e) => e.event_id), rejected: [] })
    await syncOnce()
    expect(calls.map((c) => c.body.events![0].event_id)).toEqual([ev.event_id, ev.event_id])
    expect(await outbox.count()).toBe(0)
    // Nothing left: no further request.
    await syncOnce()
    expect(calls).toHaveLength(2)
  })

  it('drops rejected events instead of retrying them forever', async () => {
    await profiles.put(profile())
    await queueEvent(SID, { type: 'quiz_answer', lesson_id: 'nope' })
    handler = (c) => json({ accepted: [], duplicates: [], rejected: [{ event_id: c.body.events![0].event_id, reason: 'unknown lesson' }] })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await syncOnce()
    expect(await outbox.count()).toBe(0)
  })

  it('sends at most 200 events per request', async () => {
    await profiles.put(profile())
    for (let i = 0; i < 250; i++) await queueEvent(SID, { type: 'tutor_turn' })
    handler = ackAll
    expect(await syncOnce()).toEqual({ sent: 250 })
    expect(calls.map((c) => c.body.events!.length)).toEqual([200, 50])
  })

  it('registers a profile created offline before sending its events', async () => {
    await profiles.put(profile({ device_token: undefined, classroom_code: 'ABC123' }))
    await queueEvent(SID, { type: 'lesson_started', lesson_id: 'l1' })
    handler = (c) =>
      c.url === '/api/students'
        ? json({ student: { id: SID, display_name: 'Mango', avatar: '🦁', class_level: 3, language: 'kn', classroom_id: 7 }, device_token: 'new-tok' }, 201)
        : ackAll(c)
    await syncOnce()
    expect(calls[0].url).toBe('/api/students')
    expect(calls[0].body).toMatchObject({ id: SID, display_name: 'Mango', classroom_code: 'ABC123' })
    expect(calls[1].headers['X-Device-Token']).toBe('new-tok')
    expect((await profiles.get(SID))?.device_token).toBe('new-tok')
    expect(await outbox.count()).toBe(0)
  })

  it('a bad classroom code does not block registration', async () => {
    await profiles.put(profile({ device_token: undefined, classroom_code: 'WRONG' }))
    handler = (c) =>
      c.body.classroom_code
        ? json({ error: { code: 'classroom_not_found', message: 'no' } }, 404)
        : json({ student: { id: SID, display_name: 'Mango', avatar: '🦁', class_level: 3, language: 'kn' }, device_token: 't2' }, 201)
    await syncOnce()
    const p = await profiles.get(SID)
    expect(p).toMatchObject({ device_token: 't2', classroom_code_invalid: true })
  })

  it('backs off exponentially up to a minute', () => {
    expect([0, 1, 2, 3, 10].map(backoffDelay)).toEqual([1000, 2000, 4000, 8000, 60000])
  })
})
