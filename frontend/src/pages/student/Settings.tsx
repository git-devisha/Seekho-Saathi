import { useQueryClient } from '@tanstack/react-query'
import { Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { LANGUAGES } from '../../lib/languages'
import { useOnline } from '../../lib/network'
import { useProfile, useSession } from '../../lib/session'

const RATES = [
  { v: 0.7, key: 'settings.speed.slow' },
  { v: 0.9, key: 'settings.speed.normal' },
  { v: 1.1, key: 'settings.speed.fast' },
]

export default function SettingsPage() {
  const profile = useProfile()
  const { t } = useI18n()
  const { updateProfile, speechRate, setSpeechRate, selectProfile, deleteProfile, clearAll } = useSession()
  const nav = useNavigate()
  const qc = useQueryClient()
  const online = useOnline()
  const [confirm, setConfirm] = useState<null | 'profile' | 'all'>(null)

  const radioCard = (checked: boolean) =>
    `press flex min-h-14 cursor-pointer items-center justify-center rounded-2xl px-3 text-center font-semibold ${
      checked ? 'bg-peacock text-white' : 'bg-white'
    } has-focus-visible:outline-3 has-focus-visible:outline-turmeric`

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('settings.title')}</h1>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-xl font-semibold">{t('common.language')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {LANGUAGES.map((l) => (
            <label key={l.code} className={radioCard(profile.language === l.code)} lang={l.code}>
              <input type="radio" name="lang" className="sr-only" checked={profile.language === l.code} onChange={() => void updateProfile({ language: l.code })} />
              {l.native_name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-display text-xl font-semibold">{t('settings.class')}</legend>
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={`${radioCard(profile.class_level === n)} font-display text-2xl`}>
              <input type="radio" name="class" className="sr-only" checked={profile.class_level === n} onChange={() => void updateProfile({ class_level: n })} />
              <span aria-hidden>{n}</span>
              <span className="sr-only">{t('common.classN', { n })}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-display text-xl font-semibold">{t('settings.speed')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {RATES.map((r) => (
            <label key={r.v} className={radioCard(speechRate === r.v)}>
              <input type="radio" name="rate" className="sr-only" checked={speechRate === r.v} onChange={() => void setSpeechRate(r.v)} />
              {t(r.key)}
            </label>
          ))}
        </div>
      </fieldset>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('settings.profile')}</h2>
        <Button
          variant="quiet"
          onClick={async () => {
            await selectProfile(null)
            nav('/')
          }}
        >
          <Users className="size-5" aria-hidden /> {t('settings.switchProfile')}
        </Button>
      </section>

      <section className="flex flex-col gap-3 rounded-card border-2 border-kumkum/30 bg-white p-4">
        <h2 className="text-xl font-semibold text-kumkum">{t('settings.privacy')}</h2>
        <p className="text-ink-soft">{t('settings.privacyNote')}</p>
        {confirm ? (
          <div role="alertdialog" aria-labelledby="confirm-text" className="flex flex-col gap-3 rounded-2xl bg-kumkum-soft p-4">
            <p id="confirm-text" className="font-semibold">
              {confirm === 'profile' ? t('settings.confirmDeleteProfile', { name: profile.display_name }) : t('settings.confirmClearAll')}
            </p>
            {confirm === 'profile' && !online && profile.device_token && <p className="text-sm">{t('settings.deleteLater')}</p>}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                onClick={async () => {
                  if (confirm === 'profile') await deleteProfile()
                  else await clearAll()
                  qc.clear()
                  nav('/', { replace: true })
                }}
              >
                <Trash2 className="size-5" aria-hidden /> {t('settings.yesDelete')}
              </Button>
              <Button variant="quiet" onClick={() => setConfirm(null)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="quiet" onClick={() => setConfirm('profile')} className="text-kumkum">
              <Trash2 className="size-5" aria-hidden /> {t('settings.deleteProfile')}
            </Button>
            <Button variant="quiet" onClick={() => setConfirm('all')} className="text-kumkum">
              <Trash2 className="size-5" aria-hidden /> {t('settings.clearAll')}
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}
