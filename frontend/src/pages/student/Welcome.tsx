import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router'
import { LanguageSwitcher } from '../../components/bits'
import { Mascot } from '../../components/Mascot'
import { LoadingState } from '../../components/ui'
import { profiles } from '../../lib/db'
import { useI18n } from '../../lib/i18n'
import { useSession } from '../../lib/session'

/** "/" — pick who is learning on this phone, or start onboarding if nobody yet. */
export default function Welcome() {
  const { t, lang, setLang } = useI18n()
  const { selectProfile } = useSession()
  const nav = useNavigate()
  const list = useQuery({ queryKey: ['profiles'], queryFn: profiles.all })

  if (list.isPending) return <LoadingState />
  if (!list.data?.length) return <Navigate to="/onboarding" replace />

  return (
    <div className="min-h-dvh">
      <header className="chalk-dots bg-board text-chalk">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 pt-4 pb-8">
          <Mascot size={72} mood="cheer" />
          <h1 className="text-3xl font-bold">{t('welcome.who')}</h1>
          <span className="ml-auto">
            <LanguageSwitcher dark value={lang} onChange={setLang} />
          </span>
        </div>
      </header>
      <main className="mx-auto -mt-4 max-w-3xl px-4 pb-10">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {list.data.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={async () => {
                  await selectProfile(p.id)
                  nav('/home')
                }}
                className="press flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-card bg-white p-4"
              >
                <span className="text-5xl" aria-hidden>
                  {p.avatar}
                </span>
                <span className="font-display text-xl font-semibold">{p.display_name}</span>
                <span className="text-sm text-ink-soft">{t('common.classN', { n: p.class_level })}</span>
              </button>
            </li>
          ))}
          <li>
            <Link
              to="/onboarding"
              className="press flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-peacock bg-peacock-soft p-4 text-peacock"
            >
              <Plus className="size-10" aria-hidden />
              <span className="font-display text-xl font-semibold">{t('welcome.addNew')}</span>
            </Link>
          </li>
        </ul>
        <p className="mt-8 text-center">
          <Link to="/teacher/login" className="inline-block min-h-12 py-3 text-ink-soft underline">
            {t('welcome.teacher')}
          </Link>
        </p>
      </main>
    </div>
  )
}
