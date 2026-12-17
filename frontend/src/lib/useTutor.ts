import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { api } from './api'
import { profiles, type Profile } from './db'
import { useI18n } from './i18n'
import { recordTutorTurn } from './learning'
import { loadBundle } from './lessons'
import { offlineTutorReply } from './offlineTutor'
import type { Lesson, TutorResponse } from './schemas'
import { requestSync } from './sync'
import { initialVoiceState, voiceReducer } from './voice/machine'
import { stt as defaultStt, type SpeechToText } from './voice/stt'
import { tts } from './voice/tts'

export type ChatMessage =
  | { id: string; role: 'student'; text: string }
  | { id: string; role: 'tutor'; text: string; response: TutorResponse; offline: boolean }

export type Pending = { lesson_id: string; question_id: string; prompt: string }

/**
 * Conversation logic for the tutor screen: voice state machine, STT/TTS wiring,
 * online tutor API with deterministic offline fallback from cached lessons.
 */
export function useTutor(opts: { profile: Profile; lesson?: Lesson; lessons: Lesson[]; speechRate: number; stt?: SpeechToText }) {
  const { profile, lesson, lessons, speechRate } = opts
  const stt = opts.stt ?? defaultStt
  const { t } = useI18n()
  const lang = profile.language
  const [voice, dispatch] = useReducer(voiceReducer, initialVoiceState)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [pending, setPending] = useState<Pending | null>(null)
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const viaVoice = useRef(false)
  const lastSent = useRef('')
  const sttSupported = stt.isSupported(lang)

  useEffect(
    () => () => {
      stt.abort()
      tts.stop()
      abortRef.current?.abort()
    },
    [stt],
  )

  const speakMessage = useCallback(
    (m: { id: string; text: string }, onEnd?: () => void) => {
      const ok = tts.speak(m.text, lang, {
        rate: speechRate,
        onEnd: () => {
          setSpeakingId((cur) => (cur === m.id ? null : cur))
          onEnd?.()
        },
      })
      setSpeakingId(ok ? m.id : null)
      return ok
    },
    [lang, speechRate],
  )

  const stopSpeaking = useCallback(() => {
    tts.stop()
    setSpeakingId(null)
    dispatch({ type: 'DONE_SPEAKING' })
  }, [])

  const listen = useCallback(() => {
    if (!sttSupported) return dispatch({ type: 'ERROR', error: 'not-supported' })
    tts.stop()
    setSpeakingId(null)
    dispatch({ type: 'LISTEN' })
    stt.start(lang, {
      onPartial: (text) => dispatch({ type: 'PARTIAL', text }),
      onFinal: (text) => {
        viaVoice.current = true
        dispatch({ type: 'HEARD', text })
      },
      onError: (error) => dispatch({ type: 'ERROR', error }),
    })
  }, [lang, stt, sttSupported])

  const stopListening = useCallback(() => stt.stop(), [stt])

  const cancel = useCallback(() => {
    stt.abort()
    tts.stop()
    setSpeakingId(null)
    abortRef.current?.abort()
    dispatch({ type: 'CANCEL' })
  }, [stt])

  const ask = useCallback(
    async (text: string) => {
      const history = messages.slice(-10).map((m) => ({ role: m.role, text: m.text }))
      let response: TutorResponse | null = null
      let offline = true
      if (navigator.onLine) {
        let token = profile.device_token
        if (!token) {
          await requestSync() // a profile made offline registers first
          token = (await profiles.get(profile.id))?.device_token
        }
        if (token) {
          abortRef.current = new AbortController()
          try {
            response = await api.tutor(
              token,
              {
                student_id: profile.id,
                message: text.slice(0, 500),
                language: lang,
                class_level: profile.class_level,
                ...(lesson ? { subject: lesson.subject, lesson_id: lesson.id } : {}),
                history,
                ...(pending ? { pending_question: { lesson_id: pending.lesson_id, question_id: pending.question_id } } : {}),
              },
              abortRef.current.signal,
            )
            offline = false
          } catch (e) {
            if ((e as Error).name === 'AbortError') return
          }
        }
      }
      // Lessons may still be loading on a slow phone; read the cached bundle directly if so.
      const pool = lessons.length ? lessons : ((await loadBundle(profile.class_level, lang).catch(() => null))?.lessons ?? [])
      response ??= offlineTutorReply({ message: text, t, lessons: pool, lesson, pending: pending ?? undefined, turn: messages.length })
      if (!response) return dispatch({ type: 'ERROR', error: 'network' })
      if (offline) void recordTutorTurn(profile.id, response.sources[0]?.lesson_id)

      const msg: ChatMessage = { id: crypto.randomUUID(), role: 'tutor', text: response.text, response, offline }
      setMessages((ms) => [...ms, msg])
      setPending(response.follow_up_question ?? null)
      const speak = viaVoice.current && tts.hasVoice(lang)
      viaVoice.current = false
      dispatch({ type: 'REPLY', speak })
      if (speak) speakMessage(msg, () => dispatch({ type: 'DONE_SPEAKING' }))
    },
    [messages, profile, lang, lesson, lessons, pending, t, speakMessage],
  )

  const send = useCallback(() => {
    const text = voice.transcript.trim()
    if (!text || voice.status === 'thinking' || voice.status === 'listening') return
    lastSent.current = text
    tts.stop()
    setSpeakingId(null)
    setMessages((ms) => [...ms, { id: crypto.randomUUID(), role: 'student', text }])
    dispatch({ type: 'SEND' })
    void ask(text)
  }, [voice, ask])

  const retry = useCallback(() => {
    if (voice.retryTo === 'listening') return listen()
    if (voice.retryTo === 'thinking') {
      dispatch({ type: 'RETRY' })
      void ask(lastSent.current)
    }
  }, [voice.retryTo, listen, ask])

  return {
    voice,
    messages,
    pending,
    sttSupported,
    speakingId,
    edit: (text: string) => {
      if (voice.status !== 'processing') viaVoice.current = false
      dispatch({ type: 'EDIT', text })
    },
    listen,
    stopListening,
    cancel,
    send,
    retry,
    skipPending: () => setPending(null),
    speakMessage: (m: { id: string; text: string }) => speakMessage(m),
    stopSpeaking,
  }
}
