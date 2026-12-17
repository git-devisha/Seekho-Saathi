import { Languages, Square, Volume2, Wifi, WifiOff } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { LANGUAGES, isLanguage, type Language } from '../lib/languages'
import { useOnline } from '../lib/network'
import { useHasVoice } from '../lib/voice/useSpeech'

/** Native-script language picker; a <select> is the most robust control on low-end phones. */
export function LanguageSwitcher({ value, onChange, dark }: { value: Language; onChange: (l: Language) => void; dark?: boolean }) {
  const { t } = useI18n()
  return (
    <label className={`relative inline-flex min-h-12 items-center gap-1 rounded-full px-3 ${dark ? 'bg-white/10 text-chalk' : 'bg-white text-ink border border-line'}`}>
      <Languages className="size-5 shrink-0" aria-hidden />
      <span className="sr-only">{t('common.language')}</span>
      <select
        value={value}
        onChange={(e) => isLanguage(e.target.value) && onChange(e.target.value)}
        className="min-h-12 cursor-pointer appearance-none bg-transparent pr-1 font-semibold focus:outline-none"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code} className="text-ink">
            {l.native_name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function NetworkPill({ dark }: { dark?: boolean }) {
  const online = useOnline()
  const { t } = useI18n()
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${
        online ? (dark ? 'bg-white/10 text-chalk' : 'bg-leaf-soft text-leaf') : 'bg-turmeric text-ink'
      }`}
    >
      {online ? <Wifi className="size-4" aria-hidden /> : <WifiOff className="size-4" aria-hidden />}
      {online ? t('net.online') : t('net.offline')}
    </span>
  )
}

/** 🔊 listen / stop toggle for a piece of text. Explains when the phone has no voice for the language. */
export function ListenButton({
  id,
  text,
  lang,
  speakingId,
  speak,
  stop,
  label,
  className = '',
}: {
  id: string
  text: string
  lang: Language
  speakingId: string | null
  speak: (id: string, text: string, lang: Language) => boolean
  stop: () => void
  label?: string
  className?: string
}) {
  const { t } = useI18n()
  const hasVoice = useHasVoice(lang)
  const active = speakingId === id
  if (!hasVoice) {
    return (
      <span className={`inline-flex items-center gap-1 text-sm text-ink-soft ${className}`} title={t('voice.noVoice')}>
        <Volume2 className="size-4 opacity-50" aria-hidden /> {t('voice.noVoiceShort')}
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={() => (active ? stop() : speak(id, text, lang))}
      aria-pressed={active}
      className={`press inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full px-3 font-semibold ${
        active ? 'bg-ink text-chalk' : 'bg-turmeric text-ink'
      } ${className}`}
    >
      {active ? <Square className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
      <span className={label ? '' : 'sr-only'}>{active ? t('voice.stop') : (label ?? t('voice.listen'))}</span>
    </button>
  )
}
