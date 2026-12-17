import { CheckCircle2, Delete, Lightbulb, XCircle } from 'lucide-react'
import { useId, useState } from 'react'
import { evaluateAnswer, type LocalEvaluation } from '../lib/evaluate'
import { useI18n } from '../lib/i18n'
import type { Language } from '../lib/languages'
import type { Question } from '../lib/schemas'
import { Button } from './ui'

const MAX_TRIES = 2

/**
 * One question with instant offline feedback. A child gets two tries; after that
 * (or when right) the explanation is shown and `onDone(firstTryCorrect)` fires.
 */
export function QuestionCard({
  q,
  lang,
  onAnswer,
  onDone,
}: {
  q: Question
  lang: Language
  onAnswer?: (answer: string, ev: LocalEvaluation) => void
  onDone?: (firstTryCorrect: boolean) => void
}) {
  const { t } = useI18n()
  const [value, setValue] = useState('')
  const [tries, setTries] = useState<LocalEvaluation[]>([])
  const [showHint, setShowHint] = useState(false)
  const inputId = useId()
  const last = tries.at(-1)
  const done = !!last && (last.correct || tries.length >= MAX_TRIES)

  function check(answer: string) {
    if (done || !answer.trim()) return
    const ev = evaluateAnswer(q, answer)
    const next = [...tries, ev]
    setTries(next)
    onAnswer?.(answer, ev)
    if (ev.correct || next.length >= MAX_TRIES) onDone?.(next[0].correct)
    else setValue('')
  }

  return (
    <div className="flex flex-col gap-4" lang={lang}>
      <p className="font-display text-2xl leading-snug font-semibold">{q.prompt}</p>

      {q.type === 'mcq' && q.options ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {q.options.map((o) => (
            <button
              key={o}
              type="button"
              disabled={done}
              onClick={() => check(o)}
              className="press min-h-14 rounded-2xl border-2 border-line bg-white px-4 py-3 text-left text-xl font-semibold hover:border-peacock disabled:opacity-60"
            >
              {o}
            </button>
          ))}
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            check(value)
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            {t('practice.yourAnswer')}
          </label>
          <div className="flex gap-2">
            <input
              id={inputId}
              value={value}
              disabled={done}
              onChange={(e) => setValue(e.target.value)}
              inputMode={q.type === 'number' ? 'numeric' : 'text'}
              autoComplete="off"
              placeholder={t('practice.typeAnswer')}
              className="min-h-14 w-full min-w-0 rounded-2xl border-2 border-line bg-white px-4 text-2xl font-semibold focus:border-peacock"
            />
            <Button type="submit" disabled={done || !value.trim()} className="shrink-0">
              {t('practice.check')}
            </Button>
          </div>
          {q.type === 'number' && !done && (
            <div className="grid grid-cols-5 gap-2" role="group" aria-label={t('practice.numberPad')}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setValue((v) => (v + d).slice(0, 8))}
                  className="press min-h-14 rounded-xl bg-white text-2xl font-bold"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setValue((v) => v.slice(0, -1))}
                className="press col-span-5 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white font-semibold"
              >
                <Delete className="size-5" aria-hidden /> {t('practice.erase')}
              </button>
            </div>
          )}
        </form>
      )}

      {!done && (
        <div>
          {showHint ? (
            <p className="flex items-start gap-2 rounded-2xl bg-turmeric-soft p-4">
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-marigold" aria-hidden />
              <span>
                <span className="font-semibold">{t('practice.hint')}: </span>
                {q.hint}
              </span>
            </p>
          ) : (
            <Button variant="quiet" onClick={() => setShowHint(true)}>
              <Lightbulb className="size-5" aria-hidden /> {t('practice.showHint')}
            </Button>
          )}
        </div>
      )}

      <div aria-live="polite">
        {last &&
          (last.correct ? (
            <div className="flex items-start gap-3 rounded-2xl bg-leaf-soft p-4">
              <CheckCircle2 className="size-7 shrink-0 text-leaf" aria-hidden />
              <div>
                <p className="font-display text-xl font-bold text-leaf">{t('feedback.correct')}</p>
                <p>{q.explanation}</p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl bg-kumkum-soft p-4">
              <XCircle className="size-7 shrink-0 text-kumkum" aria-hidden />
              <div className="flex flex-col gap-1">
                <p className="font-display text-xl font-bold text-kumkum">{t('feedback.tryAgain')}</p>
                {last.misconception && <p>{last.misconception.explanation}</p>}
                {done ? (
                  <p>
                    <span className="font-semibold">{t('practice.rightAnswer', { answer: q.answer })}</span> {q.explanation}
                  </p>
                ) : (
                  <p className="text-ink-soft">{t('practice.oneMoreTry')}</p>
                )}
              </div>
            </div>
          ))}
      </div>
    </div>
  )
}
