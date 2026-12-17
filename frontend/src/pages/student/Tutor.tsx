import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  PencilLine,
  RotateCcw,
  Send,
  Square,
  Volume2,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Mascot } from '../../components/Mascot'
import { QuestionCard } from '../../components/QuestionCard'
import { VisualActivityView } from '../../components/VisualActivityView'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { useBundle, useLesson } from '../../lib/lessons'
import { useOnline } from '../../lib/network'
import { useProfile, useSession } from '../../lib/session'
import { useTutor, type ChatMessage } from '../../lib/useTutor'
import type { SpeechToText } from '../../lib/voice/stt'
import { useHasVoice } from '../../lib/voice/useSpeech'

const STATUS_ICON = {
  idle: Mic,
  listening: Mic,
  processing: PencilLine,
  thinking: Loader2,
  speaking: Volume2,
  error: AlertCircle,
}

export default function Tutor({ sttOverride }: { sttOverride?: SpeechToText }) {
  const profile = useProfile()
  const { speechRate } = useSession()
  const { t } = useI18n()
  const online = useOnline()
  const [params] = useSearchParams()
  const lessonId = params.get('lesson') ?? undefined
  const lessonQ = useLesson(lessonId, profile.language)
  const bundle = useBundle(profile)
  const tutor = useTutor({
    profile,
    lesson: lessonQ.data,
    lessons: bundle.data?.lessons ?? [],
    speechRate,
    stt: sttOverride,
  })
  const { voice } = tutor
  const hasVoice = useHasVoice(profile.language)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [tutor.messages.length])

  const statusText =
    voice.status === 'error'
      ? t(`voice.error.${voice.error ?? 'network'}`)
      : voice.status === 'idle'
        ? tutor.sttSupported
          ? t('voice.status.idle')
          : t('voice.status.idleTyping')
        : t(`voice.status.${voice.status}`)
  const StatusIcon = STATUS_ICON[voice.status]
  const busy = voice.status === 'thinking'
  const listening = voice.status === 'listening'

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-3">
        <Mascot
          size={64}
          mood={listening ? 'listening' : busy ? 'thinking' : voice.status === 'speaking' ? 'cheer' : 'happy'}
        />
        <div>
          <h1 className="text-3xl font-bold">{t('tutor.title')}</h1>
          {lessonQ.data && (
            <p className="text-ink-soft">
              {t('tutor.about')}: {lessonQ.data.title}
            </p>
          )}
        </div>
      </header>

      {!online && (
        <p role="note" className="flex items-start gap-2 rounded-2xl bg-turmeric-soft p-4">
          <WifiOff className="mt-0.5 size-5 shrink-0 text-marigold" aria-hidden />
          {t('tutor.offlineNote')}
        </p>
      )}
      {!tutor.sttSupported && (
        <p role="note" className="flex items-start gap-2 rounded-2xl bg-white p-4" data-testid="stt-unsupported">
          <MicOff className="mt-0.5 size-5 shrink-0 text-kumkum" aria-hidden />
          {t('voice.notSupported')}
        </p>
      )}

      <ol className="flex flex-col gap-3" aria-live="polite" aria-relevant="additions" aria-label={t('tutor.conversation')}>
        {tutor.messages.length === 0 && (
          <li className="rounded-card bg-white p-4 text-kid">{t('tutor.intro', { name: profile.display_name })}</li>
        )}
        {tutor.messages.map((m) => (
          <Bubble key={m.id} m={m} tutor={tutor} hasVoice={hasVoice} />
        ))}
        {busy && (
          <li className="flex items-center gap-2 self-start rounded-card bg-white px-4 py-3 text-ink-soft">
            <Loader2 className="size-5 animate-spin" aria-hidden /> {t('voice.status.thinking')}
          </li>
        )}
      </ol>
      <div ref={endRef} />

      {/* Composer: sits above the bottom nav */}
      <div className="sticky bottom-20 z-20 flex flex-col gap-3 rounded-card border-2 border-line bg-white p-3 shadow-edge-lg">
        {tutor.pending && (
          <div className="flex items-start gap-2 rounded-2xl bg-turmeric-soft p-3">
            <p className="flex-1">
              <span className="font-semibold">{t('tutor.answering')}: </span>
              {tutor.pending.prompt}
            </p>
            <button
              type="button"
              onClick={tutor.skipPending}
              className="flex min-h-12 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-ink-soft"
            >
              <X className="size-4" aria-hidden /> {t('tutor.skip')}
            </button>
          </div>
        )}

        <p
          role="status"
          aria-live="polite"
          className={`flex items-center gap-2 font-semibold ${voice.status === 'error' ? 'text-kumkum' : 'text-ink-soft'}`}
        >
          <StatusIcon className={`size-5 shrink-0 ${busy ? 'animate-spin' : ''}`} aria-hidden />
          <span>{statusText}</span>
          {voice.status === 'error' && voice.retryTo && (
            <Button variant="quiet" compact onClick={tutor.retry} className="ml-auto">
              <RotateCcw className="size-4" aria-hidden /> {t('common.retry')}
            </Button>
          )}
        </p>

        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            tutor.send()
          }}
        >
          <button
            type="button"
            onClick={listening ? tutor.stopListening : tutor.listen}
            disabled={busy}
            aria-label={listening ? t('voice.stopListening') : t('voice.tapToTalk')}
            aria-pressed={listening}
            className={`press flex size-20 shrink-0 items-center justify-center rounded-full ${
              listening ? 'listening-ring bg-kumkum text-white' : tutor.sttSupported ? 'bg-turmeric text-ink' : 'bg-line text-ink-soft'
            }`}
          >
            {listening ? <Square className="size-9" aria-hidden /> : tutor.sttSupported ? <Mic className="size-10" aria-hidden /> : <MicOff className="size-9" aria-hidden />}
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor="tutor-input" className="text-sm font-semibold text-ink-soft">
              {voice.status === 'processing' ? t('tutor.checkHeard') : t('tutor.typeHere')}
            </label>
            <textarea
              id="tutor-input"
              rows={2}
              maxLength={500}
              value={voice.transcript}
              readOnly={listening || busy}
              onChange={(e) => tutor.edit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  tutor.send()
                }
              }}
              className="min-h-14 w-full resize-none rounded-2xl border-2 border-line px-3 py-2 text-lg focus:border-peacock"
            />
          </div>
          <div className="flex flex-col gap-2">
            {(listening || busy || voice.status === 'speaking') && (
              <Button variant="quiet" compact onClick={tutor.cancel} aria-label={t('common.cancel')} className="min-h-12">
                <X className="size-5" aria-hidden />
              </Button>
            )}
            <Button type="submit" disabled={!voice.transcript.trim() || busy || listening} aria-label={t('tutor.send')} className="min-w-14">
              <Send className="size-6" aria-hidden />
              <span className="max-sm:sr-only">{t('tutor.send')}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Bubble({
  m,
  tutor,
  hasVoice,
}: {
  m: ChatMessage
  tutor: ReturnType<typeof useTutor>
  hasVoice: boolean
}) {
  const { t } = useI18n()
  if (m.role === 'student') {
    return <li className="max-w-[85%] self-end rounded-card rounded-br-md bg-peacock px-4 py-3 text-lg text-white">{m.text}</li>
  }
  const r = m.response
  const speaking = tutor.speakingId === m.id
  return (
    <li className="flex max-w-[95%] flex-col gap-3 self-start rounded-card rounded-bl-md bg-white p-4" lang={r.language}>
      {m.offline && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-marigold">
          <WifiOff className="size-4" aria-hidden /> {t('tutor.offlineAnswer')}
        </p>
      )}
      <p className="flex items-start gap-2 text-kid whitespace-pre-line">
        {r.evaluation &&
          (r.evaluation.correct ? (
            <CheckCircle2 className="mt-1 size-6 shrink-0 text-leaf" aria-label={t('feedback.correct')} />
          ) : (
            <XCircle className="mt-1 size-6 shrink-0 text-kumkum" aria-label={t('feedback.tryAgain')} />
          ))}
        <span>{r.text}</span>
      </p>
      {r.evaluation?.misconception && <p className="rounded-xl bg-kumkum-soft p-3">{r.evaluation.misconception.explanation}</p>}
      {r.visual_activity && <VisualActivityView a={r.visual_activity} />}
      {/* The server often sends the follow-up as a quiz_question too; only show it once (answered via the box below). */}
      {r.quiz_question && r.quiz_question.id !== r.follow_up_question?.question_id && (
        <div className="rounded-2xl bg-sky p-3">
          <QuestionCard q={r.quiz_question} lang={r.language} />
        </div>
      )}
      {r.follow_up_question && (
        <p className="rounded-xl border-l-8 border-turmeric bg-turmeric-soft p-3 font-semibold">
          {r.follow_up_question.prompt}
          <span className="block text-sm font-normal text-ink-soft">{t('tutor.answerBelow')}</span>
        </p>
      )}
      {r.recommendation && (
        <Link to={`/lesson/${r.recommendation.lesson_id}`} className="press flex min-h-14 items-center gap-3 rounded-2xl bg-peacock-soft p-3">
          <BookOpen className="size-6 shrink-0 text-peacock" aria-hidden />
          <span>
            <span className="block font-semibold">{r.recommendation.title}</span>
            <span className="text-sm text-ink-soft">{r.recommendation.reason}</span>
          </span>
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {hasVoice ? (
          <>
            <Button variant="sun" compact className="min-h-12" onClick={() => (speaking ? tutor.stopSpeaking() : tutor.speakMessage(m))}>
              {speaking ? <Square className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
              {speaking ? t('voice.stop') : t('voice.listen')}
            </Button>
            {!speaking && (
              <Button variant="quiet" compact className="min-h-12" onClick={() => tutor.speakMessage(m)}>
                <RotateCcw className="size-4" aria-hidden /> {t('voice.repeat')}
              </Button>
            )}
          </>
        ) : (
          <span className="text-sm text-ink-soft">{t('voice.noVoice')}</span>
        )}
      </div>
      {r.sources.length > 0 && (
        <p className="text-xs text-ink-soft">
          {t('tutor.from')}: {r.sources.map((s) => s.title).join(', ')}
        </p>
      )}
    </li>
  )
}
