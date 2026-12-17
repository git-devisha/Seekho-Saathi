/**
 * Voice conversation state machine.
 *   IDLE → LISTENING → PROCESSING (child reviews/edits what was heard)
 *        → THINKING (tutor request) → SPEAKING → IDLE
 * CANCEL returns to IDLE from anywhere; ERROR records why; RETRY resumes.
 */
export type VoiceStatus = 'idle' | 'listening' | 'processing' | 'thinking' | 'speaking' | 'error'
export type VoiceError = 'permission' | 'no-speech' | 'not-supported' | 'network'

export type VoiceState = {
  status: VoiceStatus
  transcript: string
  error?: VoiceError
  /** Where RETRY should go back to. */
  retryTo?: 'listening' | 'thinking'
}

export type VoiceEvent =
  | { type: 'LISTEN' }
  | { type: 'PARTIAL'; text: string }
  | { type: 'HEARD'; text: string }
  | { type: 'EDIT'; text: string }
  | { type: 'SEND' }
  | { type: 'REPLY'; speak: boolean }
  | { type: 'SPEAK' }
  | { type: 'DONE_SPEAKING' }
  | { type: 'CANCEL' }
  | { type: 'ERROR'; error: VoiceError }
  | { type: 'RETRY' }
  | { type: 'RESET' }

export const initialVoiceState: VoiceState = { status: 'idle', transcript: '' }

export function voiceReducer(s: VoiceState, e: VoiceEvent): VoiceState {
  switch (e.type) {
    case 'LISTEN':
      if (s.status === 'listening' || s.status === 'thinking') return s
      return { status: 'listening', transcript: '' }
    case 'PARTIAL':
      return s.status === 'listening' ? { ...s, transcript: e.text } : s
    case 'HEARD':
      if (s.status !== 'listening') return s
      // Nothing recognised counts as a no-speech error, not an empty message.
      return e.text.trim()
        ? { status: 'processing', transcript: e.text }
        : { status: 'error', transcript: '', error: 'no-speech', retryTo: 'listening' }
    case 'EDIT':
      return s.status === 'listening' || s.status === 'thinking' ? s : { ...s, transcript: e.text }
    case 'SEND':
      if (!s.transcript.trim() || s.status === 'thinking' || s.status === 'listening') return s
      return { status: 'thinking', transcript: s.transcript }
    case 'REPLY':
      if (s.status !== 'thinking') return s
      return { status: e.speak ? 'speaking' : 'idle', transcript: '' }
    case 'SPEAK':
      return s.status === 'idle' ? { ...s, status: 'speaking' } : s
    case 'DONE_SPEAKING':
      return s.status === 'speaking' ? { ...s, status: 'idle' } : s
    case 'CANCEL':
      return { status: 'idle', transcript: s.status === 'listening' ? '' : s.transcript }
    case 'ERROR': {
      const retryTo = s.status === 'thinking' ? 'thinking' : e.error === 'not-supported' ? undefined : 'listening'
      return { status: 'error', transcript: s.transcript, error: e.error, retryTo }
    }
    case 'RETRY':
      if (s.status !== 'error' || !s.retryTo) return s
      return { status: s.retryTo, transcript: s.retryTo === 'listening' ? '' : s.transcript }
    case 'RESET':
      return initialVoiceState
  }
}
