import { GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { LanguageSwitcher } from '../../components/bits'
import { Button } from '../../components/ui'
import { api, ApiError, teacherToken } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { useTeacherLang } from '../../lib/teacherLang'

export default function TeacherLogin() {
  const { t } = useI18n()
  const { lang, change } = useTeacherLang()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api.login(email.trim(), password)
      teacherToken.set(res.access_token)
      nav('/teacher', { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 0
          ? t('error.offline')
          : err instanceof ApiError && err.status === 429
            ? t('teacher.tooMany')
            : t('teacher.loginFailed'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="teacher flex min-h-dvh flex-col items-center justify-center bg-desk px-4 py-10">
      <div className="mb-4 flex w-full max-w-sm justify-end">
        <LanguageSwitcher value={lang} onChange={change} />
      </div>
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-line bg-white p-6 shadow-panel">
        <h1 className="flex items-center gap-2 font-body text-2xl font-semibold">
          <GraduationCap className="size-7 text-peacock" aria-hidden /> {t('teacher.login')}
        </h1>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('teacher.email')}
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-11 rounded-lg border border-line px-3 text-base font-normal focus:border-peacock"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('teacher.password')}
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-11 rounded-lg border border-line px-3 text-base font-normal focus:border-peacock"
          />
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-kumkum-soft p-3 text-sm text-kumkum">
            {error}
          </p>
        )}
        <Button type="submit" compact disabled={busy} className="min-h-11 text-base font-semibold">
          {busy ? t('common.loading') : t('teacher.signIn')}
        </Button>
        {teacherToken.get() && (
          <Link to="/teacher" className="text-center text-sm text-peacock underline">
            {t('teacher.backToClasses')}
          </Link>
        )}
      </form>
      <Link to="/" className="mt-6 inline-block min-h-11 py-3 text-sm text-ink-soft underline">
        {t('teacher.studentApp')}
      </Link>
    </div>
  )
}
