import { AlertTriangle, Inbox, Loader2, RotateCcw } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import { ApiError } from '../lib/api'

type Variant = 'primary' | 'sun' | 'quiet' | 'danger'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-peacock text-white hover:bg-peacock-dark',
  sun: 'bg-turmeric text-ink hover:brightness-95',
  quiet: 'bg-white text-ink border-2 border-line hover:border-peacock',
  danger: 'bg-kumkum text-white hover:brightness-95',
}

/** Kid-sized button (≥48px). Use `compact` for teacher screens. */
export function Button({
  variant = 'primary',
  compact,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; compact?: boolean }) {
  const size = compact ? 'min-h-10 px-4 text-sm rounded-lg' : 'press min-h-12 px-5 text-lg rounded-2xl font-display font-semibold'
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-2 disabled:opacity-50 ${size} ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-10 text-ink-soft">
      <Loader2 className="size-8 animate-spin" aria-hidden />
      <span>{label ?? t('common.loading')}</span>
    </div>
  )
}

export function EmptyState({ title, body, action, icon }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-line bg-white/60 px-5 py-8 text-center">
      {icon ?? <Inbox className="size-8 text-ink-soft" aria-hidden />}
      <p className="font-semibold">{title}</p>
      {body && <p className="max-w-prose text-ink-soft">{body}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n()
  const offline = error instanceof ApiError && error.status === 0
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-card bg-kumkum-soft px-5 py-8 text-center">
      <AlertTriangle className="size-8 text-kumkum" aria-hidden />
      <p className="font-semibold">{offline ? t('error.offline') : t('error.generic')}</p>
      {!offline && error instanceof Error && <p className="text-sm text-ink-soft">{error.message}</p>}
      {onRetry && (
        <Button variant="quiet" compact onClick={onRetry}>
          <RotateCcw className="size-4" aria-hidden /> {t('common.retry')}
        </Button>
      )}
    </div>
  )
}

export function Stars({ n, of = 3, size = 'text-2xl' }: { n: number; of?: number; size?: string }) {
  const { t } = useI18n()
  return (
    <span className={`${size} tracking-tight`} role="img" aria-label={t('common.stars', { n, of })}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < n ? '' : 'opacity-25 grayscale'} aria-hidden>
          ⭐
        </span>
      ))}
    </span>
  )
}
