import { useEffect } from 'react'
import { useI18n } from './i18n'
import { isLanguage, type Language } from './languages'

const LANG_KEY = 'seekho.teacherLang'
export const teacherLang = {
  get: (): Language => {
    const v = localStorage.getItem(LANG_KEY)
    return isLanguage(v) ? v : 'en'
  },
  set: (l: Language) => localStorage.setItem(LANG_KEY, l),
}

/** Applies the teacher's own UI language (English by default) to every /teacher page. */
export function useTeacherLang() {
  const { lang, setLang } = useI18n()
  useEffect(() => setLang(teacherLang.get()), [setLang])
  return {
    lang,
    change: (l: Language) => {
      teacherLang.set(l)
      setLang(l)
    },
  }
}
