import type { Subject } from './schemas'

/** Tailwind background token per subject (kept as literal class names so Tailwind sees them). */
export const SUBJECT_BG: Record<Subject, string> = {
  english: 'bg-subject-english',
  hindi: 'bg-subject-hindi',
  kannada: 'bg-subject-kannada',
  math: 'bg-subject-math',
  evs: 'bg-subject-evs',
  social: 'bg-subject-social',
}
