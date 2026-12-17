import { useQuery, useQueryClient } from '@tanstack/react-query'
import { GraduationCap, LogOut } from 'lucide-react'
import { Link, Navigate, Outlet, useNavigate } from 'react-router'
import { api, teacherToken } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useTeacherLang } from '../lib/teacherLang'
import { LanguageSwitcher } from './bits'

export function TeacherLayout() {
  const { t } = useI18n()
  const { lang, change } = useTeacherLang()
  const nav = useNavigate()
  const qc = useQueryClient()
  const token = teacherToken.get()
  const me = useQuery({ queryKey: ['teacher', 'me'], queryFn: api.me, enabled: !!token, retry: false })

  if (!token) return <Navigate to="/teacher/login" replace />

  return (
    <div className="teacher min-h-dvh bg-desk">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-2">
          <Link to="/teacher" className="flex min-h-11 items-center gap-2 font-semibold">
            <GraduationCap className="size-6 text-peacock" aria-hidden />
            {t('teacher.portal')}
          </Link>
          <span className="ml-auto text-sm text-ink-soft max-sm:hidden">{me.data?.name}</span>
          <LanguageSwitcher value={lang} onChange={change} />
          <button
            type="button"
            onClick={() => {
              teacherToken.clear()
              qc.removeQueries({ queryKey: ['teacher'] })
              nav('/teacher/login')
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold hover:border-peacock"
          >
            <LogOut className="size-4" aria-hidden /> {t('teacher.logout')}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
