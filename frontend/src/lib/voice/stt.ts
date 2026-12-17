import { langInfo, type Language } from '../languages'
import type { VoiceError } from './machine'

export type SttHandlers = {
  onPartial: (text: string) => void
  onFinal: (text: string) => void
  onError: (e: VoiceError) => void
}

export interface SpeechToText {
  isSupported(lang: Language): boolean
  /** Only ever called from an explicit tap. Audio stays in the browser; nothing is stored. */
  start(lang: Language, h: SttHandlers): void
  stop(): void
  abort(): void
}

type RecognitionCtor = new () => {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

function ctor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

function mapError(code: string): VoiceError {
  if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') return 'permission'
  if (code === 'no-speech' || code === 'aborted') return 'no-speech'
  if (code === 'language-not-supported') return 'not-supported'
  return 'network'
}

export class BrowserSpeechRecognition implements SpeechToText {
  private rec: InstanceType<RecognitionCtor> | null = null

  isSupported(_lang: Language) {
    // The Web Speech API offers no reliable per-language probe; Chrome on Android supports en/hi/kn-IN.
    // An unsupported locale surfaces as a 'language-not-supported' error at runtime.
    return !!ctor()
  }

  start(lang: Language, h: SttHandlers) {
    const C = ctor()
    if (!C) return h.onError('not-supported')
    this.abort()
    const rec = new C()
    rec.lang = langInfo(lang).locale
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 1
    let text = ''
    let finished = false
    rec.onresult = (e) => {
      text = Array.from(e.results, (r) => r[0]?.transcript ?? '').join(' ').trim()
      const last = e.results[e.results.length - 1]
      if (last?.isFinal) {
        finished = true
        h.onFinal(text)
      } else h.onPartial(text)
    }
    rec.onerror = (e) => {
      finished = true
      h.onError(mapError(e.error))
    }
    rec.onend = () => {
      if (!finished) h.onFinal(text)
      this.rec = null
    }
    this.rec = rec
    try {
      rec.start()
    } catch {
      h.onError('permission')
    }
  }

  stop() {
    this.rec?.stop()
  }

  abort() {
    if (!this.rec) return
    this.rec.onresult = this.rec.onerror = this.rec.onend = null
    this.rec.abort()
    this.rec = null
  }
}

export const stt: SpeechToText = new BrowserSpeechRecognition()
