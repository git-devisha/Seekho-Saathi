import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'

const pct = (x: number) => `${Math.round(x * 100)}%`

export default function TeacherStudentProgress() {
  const { sid } = useParams()
  const { t } = useI18n()
  const nav = useNavigate()
  const name = (useLocation().state as { name?: string } | null)?.name
  const q = useQuery({ queryKey: ['teacher', 'student', sid], queryFn: () => api.teacherStudentProgress(sid!), enabled: !!sid })

  return (
    <div className="flex flex-col gap-5">
      <button type="button" onClick={() => nav(-1)} className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-peacock">
        <ArrowLeft className="size-4" aria-hidden /> {t('common.back')}
      </button>
      <h1 className="font-body text-2xl font-semibold">{name ? t('teacher.progressOf', { name }) : t('teacher.studentProgress')}</h1>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data.lessons.length ? (
        <EmptyState title={t('teacher.noActivity')} />
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {q.data.subjects.map((s) => (
              <li key={s.subject} className="rounded-xl border border-line bg-white p-4">
                <p className="text-sm text-ink-soft">{t(`subject.${s.subject}`)}</p>
                <p className="text-2xl font-semibold tabular-nums">{pct(s.mastery)}</p>
                <p className="text-sm">{t('teacher.lessonsCompleted', { n: s.lessons_completed })}</p>
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-desk text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('teacher.lesson')}</th>
                  <th className="px-4 py-3 font-semibold">{t('teacher.status')}</th>
                  <th className="px-4 py-3 font-semibold">{t('teacher.correctRate')}</th>
                  <th className="px-4 py-3 font-semibold">{t('teacher.mastery')}</th>
                  <th className="px-4 py-3 font-semibold">{t('teacher.lastActivity')}</th>
                </tr>
              </thead>
              <tbody>
                {q.data.lessons.map((l) => (
                  <tr key={l.lesson_id} className="border-t border-line">
                    <td className="px-4 py-2">
                      <span className="font-semibold">{l.title}</span>
                      <span className="block text-ink-soft">{t(`subject.${l.subject}`)}</span>
                    </td>
                    <td className="px-4 py-2">{t(`teacher.status.${l.status}`)}</td>
                    <td className="px-4 py-2 tabular-nums">
                      {l.correct} / {l.answered}
                    </td>
                    <td className="px-4 py-2 tabular-nums">{pct(l.mastery)}</td>
                    <td className="px-4 py-2">{l.last_activity ? new Date(l.last_activity).toLocaleDateString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {q.data.recommendations.length > 0 && (
            <section className="rounded-xl border border-line bg-white p-4">
              <h2 className="mb-2 font-body text-lg font-semibold">{t('teacher.recommendations')}</h2>
              <ul className="flex flex-col gap-2 text-sm">
                {q.data.recommendations.map((r) => (
                  <li key={r.lesson_id}>
                    <span className="font-semibold">{r.title}</span> — <span className="text-ink-soft">{r.reason}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
