import { langInfo, type Language } from '../languages'

export interface TextToSpeech {
  isSupported(): boolean
  /** True when the device has a voice for this language. */
  hasVoice(lang: Language): boolean
  speak(text: string, lang: Language, opts?: { rate?: number; onEnd?: () => void }): boolean
  /** Speak the last text again. */
  repeat(): boolean
  stop(): void
}

type Synth = SpeechSynthesis | undefined
const synth = (): Synth => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined)

/** Best voice for a locale: exact (kn-IN), then same language (kn). */
export function pickVoice(voices: readonly Pick<SpeechSynthesisVoice, 'lang'>[], lang: Language) {
  const locale = langInfo(lang).locale.toLowerCase()
  const norm = (v: { lang: string }) => v.lang.toLowerCase().replace('_', '-')
  return voices.find((v) => norm(v) === locale) ?? voices.find((v) => norm(v).split('-')[0] === lang)
}

export class BrowserSpeechSynthesis implements TextToSpeech {
  private last: { text: string; lang: Language; rate?: number; onEnd?: () => void } | null = null

  constructor() {
    // Chrome loads voices lazily; touching getVoices() kicks that off.
    synth()?.getVoices()
  }

  isSupported() {
    return !!synth()
  }

  hasVoice(lang: Language) {
    const s = synth()
    return !!s && !!pickVoice(s.getVoices(), lang)
  }

  speak(text: string, lang: Language, opts: { rate?: number; onEnd?: () => void } = {}) {
    const s = synth()
    this.last = { text, lang, ...opts }
    if (!s) return false
    const voice = pickVoice(s.getVoices(), lang) as SpeechSynthesisVoice | undefined
    if (!voice) return false
    s.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.rate = opts.rate ?? 0.9
    u.onend = u.onerror = () => opts.onEnd?.()
    s.speak(u)
    return true
  }

  repeat() {
    return this.last ? this.speak(this.last.text, this.last.lang, this.last) : false
  }

  stop() {
    synth()?.cancel()
  }
}

export const tts: TextToSpeech = new BrowserSpeechSynthesis()
