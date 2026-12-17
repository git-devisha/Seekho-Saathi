import { describe, expect, it } from 'vitest'
import { initialVoiceState, voiceReducer, type VoiceEvent, type VoiceState } from './machine'

const run = (events: VoiceEvent[], from: VoiceState = initialVoiceState) => events.reduce(voiceReducer, from)

describe('voice state machine', () => {
  it('walks the happy path IDLE → LISTENING → PROCESSING → THINKING → SPEAKING → IDLE', () => {
    let s = run([{ type: 'LISTEN' }])
    expect(s.status).toBe('listening')
    s = run([{ type: 'PARTIAL', text: 'what is' }], s)
    expect(s).toMatchObject({ status: 'listening', transcript: 'what is' })
    s = run([{ type: 'HEARD', text: 'what is carry' }], s)
    expect(s).toMatchObject({ status: 'processing', transcript: 'what is carry' })
    s = run([{ type: 'EDIT', text: 'what is carrying' }], s)
    expect(s.transcript).toBe('what is carrying')
    s = run([{ type: 'SEND' }], s)
    expect(s.status).toBe('thinking')
    s = run([{ type: 'REPLY', speak: true }], s)
    expect(s).toMatchObject({ status: 'speaking', transcript: '' })
    s = run([{ type: 'DONE_SPEAKING' }], s)
    expect(s.status).toBe('idle')
  })

  it('typed messages go IDLE → THINKING → IDLE when not speaking', () => {
    const s = run([{ type: 'EDIT', text: 'hello' }, { type: 'SEND' }])
    expect(s.status).toBe('thinking')
    expect(run([{ type: 'REPLY', speak: false }], s).status).toBe('idle')
  })

  it('does not send empty text', () => {
    expect(run([{ type: 'EDIT', text: '   ' }, { type: 'SEND' }]).status).toBe('idle')
  })

  it('permission denied → ERROR, RETRY goes back to listening', () => {
    let s = run([{ type: 'LISTEN' }, { type: 'ERROR', error: 'permission' }])
    expect(s).toMatchObject({ status: 'error', error: 'permission', retryTo: 'listening' })
    s = run([{ type: 'RETRY' }], s)
    expect(s.status).toBe('listening')
    expect(s.error).toBeUndefined()
  })

  it('empty recognition is a no-speech error', () => {
    const s = run([{ type: 'LISTEN' }, { type: 'HEARD', text: '' }])
    expect(s).toMatchObject({ status: 'error', error: 'no-speech' })
  })

  it('not-supported cannot be retried, but typing still works', () => {
    let s = run([{ type: 'ERROR', error: 'not-supported' }])
    expect(s.retryTo).toBeUndefined()
    expect(run([{ type: 'RETRY' }], s).status).toBe('error')
    s = run([{ type: 'EDIT', text: 'typed' }, { type: 'SEND' }], s)
    expect(s.status).toBe('thinking')
  })

  it('network error while thinking retries the request and keeps the text', () => {
    let s = run([{ type: 'EDIT', text: 'why?' }, { type: 'SEND' }, { type: 'ERROR', error: 'network' }])
    expect(s).toMatchObject({ status: 'error', retryTo: 'thinking', transcript: 'why?' })
    s = run([{ type: 'RETRY' }], s)
    expect(s).toMatchObject({ status: 'thinking', transcript: 'why?' })
  })

  it('CANCEL returns to idle from listening, thinking and speaking', () => {
    expect(run([{ type: 'LISTEN' }, { type: 'PARTIAL', text: 'abc' }, { type: 'CANCEL' }])).toEqual({ status: 'idle', transcript: '' })
    expect(run([{ type: 'EDIT', text: 'q' }, { type: 'SEND' }, { type: 'CANCEL' }]).status).toBe('idle')
    expect(run([{ type: 'SPEAK' }, { type: 'CANCEL' }]).status).toBe('idle')
  })

  it('ignores events that do not apply in the current state', () => {
    expect(run([{ type: 'PARTIAL', text: 'x' }])).toEqual(initialVoiceState)
    expect(run([{ type: 'REPLY', speak: true }])).toEqual(initialVoiceState)
    const thinking = run([{ type: 'EDIT', text: 'q' }, { type: 'SEND' }])
    expect(run([{ type: 'LISTEN' }], thinking).status).toBe('thinking')
  })
})
