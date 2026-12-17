import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ListenButton } from '../../components/bits'
import { Mascot } from '../../components/Mascot'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { LANGUAGES, type Language } from '../../lib/languages'
import { useSession } from '../../lib/session'
import { useSpeech } from '../../lib/voice/useSpeech'

import { AVATARS } from '../../lib/avatars'

export default function Onboarding() {
  const { t, lang, setLang } = useI18n()
  const { createProfile } = useSession()
  const nav = useNavigate()
  const { speak, stop, speakingId } = useSpeech()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [language, setLanguage] = useState<Language | null>(null)
  const [classLevel, setClassLevel] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(AVATARS[0])
  const [code, setCode] = useState('')
  const [saving, setSaving] = useState(false)

  const titles = { 1: t('onboard.pickLanguage'), 2: t('onboard.pickClass'), 3: t('onboard.aboutYou') }

  async function finish(e: React.FormEvent) {
    e.preventDefault()
    if (!language || !classLevel || !name.trim()) return
    setSaving(true)
    await createProfile({ display_name: name.slice(0, 30), avatar, class_level: classLevel, language, classroom_code: code })
    nav('/home', { replace: true })
  }

  return (
    <div className="min-h-dvh">
      <header className="chalk-dots bg-board text-chalk">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 1 | 2)}
              className="flex size-12 items-center justify-center rounded-full bg-white/10"
              aria-label={t('common.back')}
            >
              <ArrowLeft aria-hidden />
            </button>
          ) : (
            <Mascot size={56} mood="cheer" />
          )}
          <div>
            <p className="text-sm text-chalk/80">{t('onboard.step', { n: step, of: 3 })}</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{titles[step]}</h1>
          </div>
        </div>
        <ol className="mx-auto flex max-w-3xl gap-2 px-4 pb-4" aria-hidden>
          {[1, 2, 3].map((n) => (
            <li key={n} className={`h-2 flex-1 rounded-full ${n <= step ? 'bg-turmeric' : 'bg-white/20'}`} />
          ))}
        </ol>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        {step === 1 && (
          <ul className="grid gap-4">
            {LANGUAGES.map((l) => (
              <li key={l.code} className="flex items-stretch gap-3">
                <button
                  type="button"
                  lang={l.code}
                  onClick={() => {
                    setLanguage(l.code)
                    setLang(l.code)
                    setStep(2)
                  }}
                  aria-pressed={language === l.code}
                  className={`press flex min-h-24 flex-1 items-center gap-4 rounded-card bg-white px-5 text-left ${
                    language === l.code ? 'ring-4 ring-peacock' : ''
                  }`}
                >
                  <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-board font-display text-4xl text-chalk" aria-hidden>
                    {l.sample}
                  </span>
                  <span className="font-display text-3xl font-bold">{l.native_name}</span>
                </button>
                <ListenButton
                  id={`lang-${l.code}`}
                  text={l.native_name}
                  lang={l.code}
                  speak={speak}
                  stop={stop}
                  speakingId={speakingId}
                  className="self-center"
                />
              </li>
            ))}
          </ul>
        )}

        {step === 2 && (
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  setClassLevel(n)
                  setStep(3)
                }}
                aria-label={t('common.classN', { n })}
                aria-pressed={classLevel === n}
                className={`press flex aspect-square min-h-24 flex-col items-center justify-center rounded-card bg-white ${
                  classLevel === n ? 'ring-4 ring-peacock' : ''
                }`}
              >
                <span className="font-display text-6xl font-bold text-peacock" aria-hidden>
                  {n}
                </span>
                <span className="text-sm text-ink-soft" aria-hidden>
                  {t('onboard.class')}
                </span>
              </button>
            ))}
          </div>
        )}

        {step === 3 && (
          <form onSubmit={finish} className="flex flex-col gap-6" lang={lang}>
            <div className="flex flex-col gap-2">
              <label htmlFor="nick" className="font-display text-xl font-semibold">
                {t('onboard.nickname')}
              </label>
              <input
                id="nick"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={30}
                required
                autoComplete="off"
                className="min-h-14 rounded-2xl border-2 border-line bg-white px-4 text-2xl focus:border-peacock"
              />
              <p className="flex items-start gap-2 text-ink-soft">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-leaf" aria-hidden />
                {t('onboard.nicknameTip')}
              </p>
            </div>

            <fieldset>
              <legend className="mb-2 font-display text-xl font-semibold">{t('onboard.avatar')}</legend>
              <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
                {AVATARS.map((a) => (
                  <label key={a} className="cursor-pointer">
                    <input type="radio" name="avatar" value={a} checked={avatar === a} onChange={() => setAvatar(a)} className="peer sr-only" />
                    <span className="press flex min-h-16 items-center justify-center rounded-2xl bg-white text-4xl peer-checked:bg-turmeric peer-checked:ring-4 peer-checked:ring-ink peer-focus-visible:outline-3 peer-focus-visible:outline-turmeric">
                      {a}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-col gap-2">
              <label htmlFor="code" className="font-semibold">
                {t('onboard.classCode')} <span className="font-normal text-ink-soft">({t('common.optional')})</span>
              </label>
              <input
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={12}
                autoComplete="off"
                className="min-h-12 max-w-60 rounded-xl border-2 border-line bg-white px-4 text-xl tracking-widest uppercase focus:border-peacock"
              />
              <p className="text-sm text-ink-soft">{t('onboard.classCodeTip')}</p>
            </div>

            <Button type="submit" variant="sun" disabled={!name.trim() || saving} className="min-h-16 text-2xl">
              {t('onboard.start')}
            </Button>
          </form>
        )}
      </main>
    </div>
  )
}
