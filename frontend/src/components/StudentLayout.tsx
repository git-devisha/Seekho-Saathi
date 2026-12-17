import { BarChart3, Home, MessageCircleQuestion, Settings } from 'lucide-react'
import { useEffect } from 'react'
import { Link, NavLink, Navigate, Outlet } from 'react-router'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import { LanguageSwitcher, NetworkPill } from './bits'
import { Mascot } from './Mascot'
import { LoadingState } from './ui'

const NAV = [
  { to: '/home', icon: Home, key: 'nav.home' },
  { to: '/tutor', icon: MessageCircleQuestion, key: 'nav.tutor' },
  { to: '/progress', icon: BarChart3, key: 'nav.progress' },
  { to: '/settings', icon: Settings, key: 'nav.settings' },
]

export function StudentLayout() {
  const { ready, profile, updateProfile } = useSession()
  const { t, lang, setLang } = useI18n()

  useEffect(() => {
    if (profile) setLang(profile.language)
  }, [profile, setLang])

  if (!ready) return <LoadingState />
  if (!profile) return <Navigate to="/" replace />
  if (lang !== profile.language) return null // one tick while the UI language catches up; avoids a flash of the wrong language

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:p-2">
        {t('common.skip')}
      </a>
      <header className="chalk-dots sticky top-0 z-30 bg-board text-chalk">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
          <Link to="/home" className="flex min-h-12 items-center gap-1 rounded-lg pr-2" aria-label={t('app.name')}>
            <Mascot size={40} />
            <span className="font-display text-xl font-bold max-[440px]:sr-only">{t('app.name')}</span>
          </Link>
          <span className="ml-auto" />
          <NetworkPill dark />
          <LanguageSwitcher dark value={profile.language} onChange={(language) => void updateProfile({ language })} />
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-28">
        <Outlet />
      </main>

      <nav aria-label={t('nav.label')} className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-white">
        <ul className="mx-auto grid max-w-3xl grid-cols-4">
          {NAV.map(({ to, icon: Icon, key }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-0.5 text-sm font-semibold ${
                    isActive ? 'text-peacock' : 'text-ink-soft'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`rounded-full px-4 py-0.5 ${isActive ? 'bg-peacock-soft' : ''}`}>
                      <Icon className="size-6" aria-hidden />
                    </span>
                    {t(key)}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
