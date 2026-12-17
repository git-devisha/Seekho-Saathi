import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { bundles, progress, type Profile } from './db'
import type { Language } from './languages'
import type { Bundle, Lesson } from './schemas'

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

/** Network first; the IndexedDB copy is the offline source of truth. */
export async function loadBundle(cls: number, lang: Language): Promise<Bundle> {
  const cached = await bundles.get(cls, lang)
  if (!online() && cached) return cached
  try {
    const b = await api.bundle(cls, lang)
    if (cached?.version !== b.version) await bundles.put(cls, lang, b)
    return b
  } catch (e) {
    if (cached) return cached
    throw e
  }
}

export function useBundle(profile: Pick<Profile, 'class_level' | 'language'>) {
  return useQuery({
    queryKey: ['bundle', profile.class_level, profile.language],
    queryFn: () => loadBundle(profile.class_level, profile.language),
    staleTime: 5 * 60_000,
  })
}

/** A lesson in the wanted language, from any cached bundle first, then the network. */
export async function loadLesson(id: string, lang: Language): Promise<Lesson> {
  const all = await bundles.all()
  const find = (l?: Language) => all.filter((b) => !l || b.key.endsWith(`-${l}`)).flatMap((b) => b.lessons).find((x) => x.id === id)
  const local = find(lang)
  if (local) return local
  try {
    return await api.lesson(id, lang)
  } catch (e) {
    const any = find()
    if (any) return any
    throw e
  }
}

export function useLesson(id: string | undefined, lang: Language) {
  return useQuery({
    queryKey: ['lesson', id, lang],
    queryFn: () => loadLesson(id!, lang),
    enabled: !!id,
    staleTime: 5 * 60_000,
  })
}

/** Split an explanation into short, listenable cards (sentence pairs). */
export function explanationCards(text: string): string[] {
  const sentences = text.match(/[^.!?।]+[.!?।]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text]
  const cards: string[] = []
  for (let i = 0; i < sentences.length; i += 2) cards.push(sentences.slice(i, i + 2).join(' '))
  return cards
}

export function useLocalProgress(profileId: string) {
  return useQuery({ queryKey: ['progress', profileId], queryFn: () => progress.forProfile(profileId) })
}
