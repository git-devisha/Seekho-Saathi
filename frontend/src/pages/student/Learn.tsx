import { CheckCircle2, ChevronRight } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { SubjectArt } from '../../components/SubjectArt'
import { SUBJECT_BG } from '../../lib/subjects'
import { EmptyState, ErrorState, LoadingState, Stars } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { useBundle, useLocalProgress } from '../../lib/lessons'
import { SubjectSchema } from '../../lib/schemas'
import { useProfile } from '../../lib/session'

export default function Learn() {
  const { subject: raw } = useParams()
  const subject = SubjectSchema.safeParse(raw)
  const profile = useProfile()
  const { t } = useI18n()
  const bundle = useBundle(profile)
  const local = useLocalProgress(profile.id)

  if (!subject.success) return <EmptyState title={t('error.notFound')} action={<Link to="/home">{t('nav.home')}</Link>} />
  const s = subject.data
  const lessons = bundle.data?.lessons.filter((l) => l.subject === s) ?? []
  const prog = new Map((local.data ?? []).map((p) => [p.lesson_id, p]))

  return (
    <div className="flex flex-col gap-5">
      <header className={`flex items-center gap-4 rounded-card p-4 ${SUBJECT_BG[s]}`}>
        <SubjectArt subject={s} size={72} />
        <h1 className="text-3xl font-bold">{t(`subject.${s}`)}</h1>
      </header>
      {bundle.isPending ? (
        <LoadingState />
      ) : bundle.isError ? (
        <ErrorState error={bundle.error} onRetry={() => void bundle.refetch()} />
      ) : !lessons.length ? (
        <EmptyState title={t('home.noLessons')} />
      ) : (
        <ol className="flex flex-col gap-3">
          {lessons.map((l, i) => {
            const p = prog.get(l.id)
            return (
              <li key={l.id}>
                <Link to={`/lesson/${l.id}`} className="press flex min-h-20 items-center gap-4 rounded-card bg-white p-4">
                  <span
                    className={`flex size-12 shrink-0 items-center justify-center rounded-full font-display text-2xl font-bold ${
                      p?.status === 'completed' ? 'bg-leaf text-white' : 'bg-sky text-ink'
                    }`}
                    aria-hidden
                  >
                    {p?.status === 'completed' ? <CheckCircle2 /> : i + 1}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="font-display text-xl font-semibold">{l.title}</span>
                    {p?.status === 'completed' ? (
                      <Stars n={p.stars} size="text-base" />
                    ) : p ? (
                      <span className="text-sm text-peacock">{t('learn.started')}</span>
                    ) : null}
                  </span>
                  <ChevronRight className="ml-auto size-6 shrink-0 text-ink-soft" aria-hidden />
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
