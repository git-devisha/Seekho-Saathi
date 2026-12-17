import { useQuery } from '@tanstack/react-query'
import { CloudUpload } from 'lucide-react'
import { Link } from 'react-router'
import { Mascot } from '../../components/Mascot'
import { SubjectArt } from '../../components/SubjectArt'
import { SUBJECT_BG } from '../../lib/subjects'
import { EmptyState, LoadingState, Stars } from '../../components/ui'
import { outbox } from '../../lib/db'
import { useI18n } from '../../lib/i18n'
import { useLocalProgress } from '../../lib/lessons'
import { SUBJECTS } from '../../lib/schemas'
import { useProfile } from '../../lib/session'

export default function ProgressPage() {
  const profile = useProfile()
  const { t } = useI18n()
  const local = useLocalProgress(profile.id)
  const waiting = useQuery({
    queryKey: ['outbox', profile.id],
    queryFn: async () => (await outbox.forStudent(profile.id)).length,
    refetchInterval: 5000,
  })

  if (local.isPending) return <LoadingState />
  const list = local.data ?? []
  const stars = list.reduce((s, p) => s + p.stars, 0)
  const completed = list.filter((p) => p.status === 'completed').length

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{t('progress.title')}</h1>
      <section className="chalk-dots flex items-center gap-4 rounded-card bg-board p-5 text-chalk">
        <Mascot size={80} mood="cheer" />
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1">
          <dt className="text-chalk/80">{t('progress.stars')}</dt>
          <dd className="row-start-2 font-display text-4xl font-bold" data-testid="total-stars">
            ⭐ {stars}
          </dd>
          <dt className="text-chalk/80">{t('progress.completed')}</dt>
          <dd className="row-start-2 font-display text-4xl font-bold">{completed}</dd>
        </dl>
      </section>

      {!!waiting.data && (
        <p className="flex items-center gap-2 text-ink-soft">
          <CloudUpload className="size-5" aria-hidden /> {t('progress.waitingSync', { n: waiting.data })}
        </p>
      )}

      {!list.length ? (
        <EmptyState
          title={t('progress.empty')}
          action={
            <Link to="/home" className="press inline-flex min-h-12 items-center rounded-2xl bg-turmeric px-5 font-semibold">
              {t('progress.startLearning')}
            </Link>
          }
        />
      ) : (
        SUBJECTS.filter((s) => list.some((p) => p.subject === s)).map((s) => (
          <section key={s} aria-labelledby={`p-${s}`} className="flex flex-col gap-2">
            <h2 id={`p-${s}`} className={`flex items-center gap-3 rounded-card p-3 text-2xl font-bold ${SUBJECT_BG[s]}`}>
              <SubjectArt subject={s} size={40} /> {t(`subject.${s}`)}
            </h2>
            <ul className="flex flex-col gap-2">
              {list
                .filter((p) => p.subject === s)
                .map((p) => (
                  <li key={p.key}>
                    <Link to={`/lesson/${p.lesson_id}`} className="flex min-h-16 flex-wrap items-center gap-x-3 rounded-2xl bg-white p-3">
                      <span className="font-semibold">{p.title}</span>
                      <span className="ml-auto">
                        {p.status === 'completed' ? <Stars n={p.stars} size="text-lg" /> : <span className="text-peacock">{t('learn.started')}</span>}
                      </span>
                      {p.answered > 0 && (
                        <span className="w-full text-sm text-ink-soft">{t('progress.answers', { correct: p.correct, answered: p.answered })}</span>
                      )}
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
