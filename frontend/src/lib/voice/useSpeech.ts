import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { Language } from '../languages'
import { useSession } from '../session'
import { tts } from './tts'

function subscribeVoices(cb: () => void) {
  const s = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  s?.addEventListener?.('voiceschanged', cb)
  return () => s?.removeEventListener?.('voiceschanged', cb)
}

/** Re-renders when the device's voice list loads/changes. */
export function useHasVoice(lang: Language) {
  return useSyncExternalStore(subscribeVoices, () => tts.hasVoice(lang), () => false)
}

/** Read-aloud helper shared by lesson cards, onboarding and tutor bubbles. One thing speaks at a time. */
export function useSpeech() {
  const { speechRate } = useSession()
  const [speakingId, setSpeakingId] = useState<string | null>(null)

  useEffect(() => () => tts.stop(), [])

  const speak = useCallback(
    (id: string, text: string, lang: Language, onEnd?: () => void) => {
      const ok = tts.speak(text, lang, {
        rate: speechRate,
        onEnd: () => {
          setSpeakingId((cur) => (cur === id ? null : cur))
          onEnd?.()
        },
      })
      setSpeakingId(ok ? id : null)
      return ok
    },
    [speechRate],
  )

  const stop = useCallback(() => {
    tts.stop()
    setSpeakingId(null)
  }, [])

  return { speak, stop, speakingId }
}
