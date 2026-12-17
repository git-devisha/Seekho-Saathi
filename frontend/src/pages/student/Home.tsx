import { useQuery } from '@tanstack/react-query'
import { BookOpen, ClipboardList, Mic, WifiOff } from 'lucide-react'
import { Link } from 'react-router'
import { Mascot } from '../../components/Mascot'
import { SubjectArt } from '../../components/SubjectArt'
import { SUBJECT_BG } from '../../lib/subjects'
import { EmptyState, ErrorState, LoadingState, Stars } from '../../components/ui'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { nextLesson } from '../../lib/learning'
import { useBundle, useLocalProgress } from '../../lib/lessons'
import { useOnline } from '../../lib/network'
import { SUBJECTS } from '../../lib/schemas'
import { useProfile } from '../../lib/session'

export default function Home() {
  const profile = useProfile()
  const { t } = useI18n()
  const online = useOnline()
  const bundle = useBundle(profile)
  const local = useLocalProgress(profile.id)
  const token = profile.device_token
  const server = useQuery({
    queryKey: ['serverProgress', profile.id],
    queryFn: () => api.progress(profile.id, token!),
    enabled: online && !!token,
    retry: false,
  })
  const assignments = useQuery({
    queryKey: ['assignments', profile.id],
    queryFn: () => api.assignments(profile.id, token!),
    enabled: online && !!token,
    retry: false,
  })

  const lessons = bundle.data?.lessons ?? []
  const totalStars = (local.data ?? []).reduce((s, p) => s + p.stars, 0)
  const serverRec = server.data?.recommendations[0]
  const localRec = nextLesson(lessons, local.data ?? [])
  const rec = serverRec
    ? { id: serverRec.lesson_id, title: serverRec.title, reason: serverRec.reason }
    : localRec && { id: localRec.lesson.id, title: localRec.lesson.title, reason: t(`home.reason.${localRec.reason}`) }
  const openAssignments = assignments.data?.filter((a) => !a.completed) ?? []

  return (
    <div className="flex flex-col gap-6">
      <section className="flex items-center gap-3">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-white text-4xl shadow-edge" aria-hidden>
          {profile.avatar}
        </span>
        <div className="min-w-0">
          <h1 className="text-3xl font-bold">{t('home.hello', { name: profile.display_name })}</h1>
          <p className="flex flex-wrap items-center gap-2 text-ink-soft">
            {t('common.classN', { n: profile.class_level })}
            <Stars n={Math.min(totalStars, 3)} size="text-lg" />
            <span>{t('home.starsTotal', { n: totalStars })}</span>
          </p>
        </div>
      </section>

      {!online && (
        <p className="flex items-start gap-2 rounded-2xl bg-turmeric-soft p-4" role="note">
          <WifiOff className="mt-0.5 size-5 shrink-0 text-marigold" aria-hidden />
          {t('net.offlineLearning')}
        </p>
      )}
      {profile.classroom_code_invalid && <p className="rounded-2xl bg-kumkum-soft p-4">{t('home.badClassCode')}</p>}

      <Link
        to="/tutor"
        className="press chalk-dots flex min-h-28 items-center gap-4 rounded-card bg-board px-5 py-4 text-chalk"
      >
        <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-turmeric text-ink">
          <Mic className="size-10" aria-hidden />
        </span>
        <span className="flex flex-col">
          <span className="font-display text-2xl font-bold">{t('home.askSaathi')}</span>
          <span className="text-chalk/85">{online ? t('home.askSaathiSub') : t('net.tutorNeedsInternet')}</span>
        </span>
        <Mascot size={64} className="ml-auto hidden sm:block" />
      </Link>

      {rec && (
        <section aria-labelledby="continue-h">
          <h2 id="continue-h" className="mb-2 text-2xl font-bold">
            {t('home.continue')}
          </h2>
          <Link to={`/lesson/${rec.id}`} className="press flex min-h-20 items-center gap-4 rounded-card bg-white p-4">
            <BookOpen className="size-10 shrink-0 text-peacock" aria-hidden />
            <span className="flex flex-col">
              <span className="font-display text-xl font-semibold">{rec.title}</span>
              <span className="text-ink-soft">{rec.reason}</span>
            </span>
          </Link>
        </section>
      )}

      {openAssignments.length > 0 && (
        <section aria-labelledby="hw-h">
          <h2 id="hw-h" className="mb-2 text-2xl font-bold">
            {t('home.fromTeacher')}
          </h2>
          <ul className="flex flex-col gap-3">
            {openAssignments.map((a) => (
              <li key={a.id}>
                <Link to={`/lesson/${a.lesson_id}`} className="press flex min-h-16 items-center gap-3 rounded-card bg-lotus p-4">
                  <ClipboardList className="size-7 shrink-0" aria-hidden />
                  <span className="font-semibold">{a.title}</span>
                  {a.due_date && <span className="ml-auto text-sm">{t('home.due', { date: a.due_date })}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="subjects-h">
        <h2 id="subjects-h" className="mb-2 text-2xl font-bold">
          {t('home.subjects')}
        </h2>
        {bundle.isPending ? (
          <LoadingState />
        ) : bundle.isError ? (
          <ErrorState error={bundle.error} onRetry={() => void bundle.refetch()} />
        ) : !lessons.length ? (
          <EmptyState title={t('home.noLessons')} />
        ) : (
          <ul className="grid grid-cols-2 gap-4">
            {SUBJECTS.filter((s) => lessons.some((l) => l.subject === s)).map((s) => (
              <li key={s}>
                <Link
                  to={`/learn/${s}`}
                  className={`press flex min-h-36 flex-col items-start justify-between gap-2 rounded-card p-4 ${SUBJECT_BG[s]}`}
                >
                  <SubjectArt subject={s} size={56} />
                  <span>
                    <span className="block font-display text-xl leading-tight font-bold">{t(`subject.${s}`)}</span>
                    <span className="text-sm text-ink-soft">
                      {t('home.lessonCount', { n: lessons.filter((l) => l.subject === s).length })}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
