import { useQueryClient } from '@tanstack/react-query'
import { Hand, MessageCircleQuestion, PencilLine, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { ListenButton } from '../../components/bits'
import { SUBJECT_BG } from '../../lib/subjects'
import { ErrorState, LoadingState } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { startLesson } from '../../lib/learning'
import { explanationCards, useLesson } from '../../lib/lessons'
import { useProfile } from '../../lib/session'
import { useSpeech } from '../../lib/voice/useSpeech'

export default function LessonPage() {
  const { id } = useParams()
  const profile = useProfile()
  const { t } = useI18n()
  const qc = useQueryClient()
  const lesson = useLesson(id, profile.language)
  const { speak, stop, speakingId } = useSpeech()
  const l = lesson.data

  useEffect(() => {
    if (l) void startLesson(profile.id, l).then(() => qc.invalidateQueries({ queryKey: ['progress', profile.id] }))
  }, [l, profile.id, qc])

  if (lesson.isPending) return <LoadingState />
  if (lesson.isError || !l) return <ErrorState error={lesson.error} onRetry={() => void lesson.refetch()} />

  const listen = { speak, stop, speakingId, lang: l.language }

  return (
    <article className="flex flex-col gap-5" lang={l.language}>
      <header className={`rounded-card p-5 ${SUBJECT_BG[l.subject]}`}>
        <p className="text-ink-soft">{t(`subject.${l.subject}`)}</p>
        <h1 className="text-3xl font-bold">{l.title}</h1>
        {l.fallback_language && <p className="mt-2 rounded-xl bg-white/70 p-2 text-sm">{t('lesson.fallback')}</p>}
      </header>

      <section aria-labelledby="learn-h" className="flex flex-col gap-3">
        <h2 id="learn-h" className="flex items-center gap-2 text-2xl font-bold">
          <Sparkles className="size-6 text-marigold" aria-hidden /> {t('lesson.learn')}
        </h2>
        {explanationCards(l.explanation).map((c, i) => (
          <div key={i} className="flex items-start gap-3 rounded-card bg-white p-4 shadow-panel">
            <p className="flex-1 text-kid">{c}</p>
            <ListenButton id={`exp-${i}`} text={c} {...listen} />
          </div>
        ))}
      </section>

      {l.examples.length > 0 && (
        <section aria-labelledby="ex-h" className="flex flex-col gap-3">
          <h2 id="ex-h" className="text-2xl font-bold">
            {t('lesson.examples')}
          </h2>
          {l.examples.map((e, i) => (
            <div key={i} className="flex items-start gap-3 rounded-card border-l-8 border-turmeric bg-white p-4">
              <p className="flex-1 text-kid">{e}</p>
              <ListenButton id={`ex-${i}`} text={e} {...listen} />
            </div>
          ))}
        </section>
      )}

      {l.activities.length > 0 && (
        <section aria-labelledby="act-h" className="chalk-dots flex flex-col gap-3 rounded-card bg-board p-5 text-chalk">
          <h2 id="act-h" className="flex items-center gap-2 text-2xl font-bold">
            <Hand className="size-6" aria-hidden /> {t('lesson.tryThis')}
          </h2>
          {l.activities.map((a, i) => (
            <div key={i} className="flex items-start gap-3">
              <p className="flex-1 text-kid">{a}</p>
              <ListenButton id={`act-${i}`} text={a} {...listen} />
            </div>
          ))}
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          to={`/tutor?lesson=${encodeURIComponent(l.id)}`}
          className="press flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-peacock px-5 font-display text-xl font-semibold text-white"
        >
          <MessageCircleQuestion className="size-6" aria-hidden /> {t('lesson.ask')}
        </Link>
        <Link
          to={`/practice/${encodeURIComponent(l.id)}`}
          className="press flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-turmeric px-5 font-display text-xl font-semibold text-ink"
        >
          <PencilLine className="size-6" aria-hidden /> {t('lesson.practise')}
        </Link>
      </div>

      <p className="text-sm text-ink-soft">
        {l.source.framework}: {l.source.reference}
      </p>
    </article>
  )
}
