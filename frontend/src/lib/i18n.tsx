import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import en from '../locales/en.json'
import hi from '../locales/hi.json'
import kn from '../locales/kn.json'
import type { Language } from './languages'

type Dict = Record<string, string>
export const LOCALES: Record<Language, Dict> = { en, hi, kn }

export type TFn = (key: string, vars?: Record<string, string | number>) => string

/** Lookup with English fallback, then the key itself. `{name}` placeholders are filled from vars. */
export function translate(lang: Language, key: string, vars?: Record<string, string | number>) {
  const s = LOCALES[lang]?.[key] ?? LOCALES.en[key] ?? key
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s
}

type Ctx = { lang: Language; setLang: (l: Language) => void; t: TFn }
const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ initial = 'en', children }: { initial?: Language; children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(initial)
  const setLang = useCallback((l: Language) => setLangState(l), [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const t = useCallback<TFn>((key, vars) => translate(lang, key, vars), [lang])
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const c = useContext(I18nContext)
  if (!c) throw new Error('useI18n outside I18nProvider')
  return c
}
