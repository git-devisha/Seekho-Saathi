import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ListenButton } from '../../components/bits'
import { Mascot } from '../../components/Mascot'
import { QuestionCard } from '../../components/QuestionCard'
import { Button, EmptyState, ErrorState, LoadingState, Stars } from '../../components/ui'
import { starsFor } from '../../lib/evaluate'
import { useI18n } from '../../lib/i18n'
import { completeLesson, recordAnswer, startLesson } from '../../lib/learning'
import { useLesson } from '../../lib/lessons'
import { useProfile } from '../../lib/session'
import { useSpeech } from '../../lib/voice/useSpeech'

export default function Practice() {
  const { lessonId } = useParams()
  const profile = useProfile()
  const { t } = useI18n()
  const qc = useQueryClient()
  const lesson = useLesson(lessonId, profile.language)
  const { speak, stop, speakingId } = useSpeech()
  const [index, setIndex] = useState(0)
  const [firstTry, setFirstTry] = useState<boolean[]>([])
  const [round, setRound] = useState(0)

  const l = lesson.data
  if (lesson.isPending) return <LoadingState />
  if (lesson.isError || !l) return <ErrorState error={lesson.error} onRetry={() => void lesson.refetch()} />
  if (!l.questions.length) return <EmptyState title={t('practice.none')} />

  const total = l.questions.length
  const finished = index >= total
  const answeredCurrent = firstTry.length > index
  const correct = firstTry.filter(Boolean).length
  const stars = starsFor(correct, total)
  const refresh = () => qc.invalidateQueries({ queryKey: ['progress', profile.id] })

  if (finished) {
    return (
      <section className="flex flex-col items-center gap-4 py-6 text-center" aria-live="polite">
        <Mascot size={120} mood="cheer" />
        <h1 className="text-3xl font-bold">{t('practice.doneTitle')}</h1>
        <Stars n={stars} size="text-5xl" />
        <p className="text-xl">{t('practice.score', { correct, total })}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button
            variant="quiet"
            onClick={() => {
              setIndex(0)
              setFirstTry([])
              setRound((r) => r + 1)
            }}
          >
            <RotateCcw className="size-5" aria-hidden /> {t('practice.again')}
          </Button>
          <Link
            to={`/learn/${l.subject}`}
            className="press inline-flex min-h-12 items-center rounded-2xl bg-peacock px-5 font-display text-lg font-semibold text-white"
          >
            {t('practice.moreLessons')}
          </Link>
        </div>
      </section>
    )
  }

  const q = l.questions[index]
  return (
    <section className="flex flex-col gap-4" aria-labelledby="pq-h">
      <div className="flex items-center gap-3">
        <h1 id="pq-h" className="text-xl font-bold">
          {l.title}
        </h1>
        <span className="ml-auto rounded-full bg-white px-3 py-1 font-semibold">
          {t('practice.progress', { n: index + 1, total })}
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-white" aria-hidden>
        <div className="h-full bg-turmeric" style={{ width: `${(index / total) * 100}%` }} />
      </div>
      <div className="rounded-card bg-white/70 p-4">
        <div className="mb-2 flex justify-end">
          <ListenButton id={`q-${q.id}`} text={q.prompt} lang={l.language} speak={speak} stop={stop} speakingId={speakingId} />
        </div>
        <QuestionCard
          key={`${round}-${q.id}`}
          q={q}
          lang={l.language}
          onAnswer={(answer, ev) => {
            void startLesson(profile.id, l) // no-op if already started
              .then(() => recordAnswer(profile.id, l, q.id, answer, ev.correct))
              .then(refresh)
          }}
          onDone={(ok) => setFirstTry((f) => [...f, ok])}
        />
      </div>
      {answeredCurrent && (
        <Button
          variant="sun"
          className="min-h-16 text-2xl"
          onClick={() => {
            const next = index + 1
            if (next >= total) void completeLesson(profile.id, l, starsFor(firstTry.filter(Boolean).length, total)).then(refresh)
            setIndex(next)
          }}
        >
          {index + 1 >= total ? t('practice.finish') : t('practice.next')} <ArrowRight className="size-6" aria-hidden />
        </Button>
      )}
    </section>
  )
}
