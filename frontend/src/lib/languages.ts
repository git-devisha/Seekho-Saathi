/** Supported languages. Adding one = a locale JSON in src/locales + an entry here. */
export const LANGUAGES = [
  { code: 'kn', name: 'Kannada', native_name: 'ಕನ್ನಡ', locale: 'kn-IN', sample: 'ಕ' },
  { code: 'hi', name: 'Hindi', native_name: 'हिन्दी', locale: 'hi-IN', sample: 'अ' },
  { code: 'en', name: 'English', native_name: 'English', locale: 'en-IN', sample: 'A' },
] as const

export type Language = (typeof LANGUAGES)[number]['code']
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [Language, ...Language[]]

export function langInfo(code: Language) {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[2]
}

export function isLanguage(v: unknown): v is Language {
  return LANGUAGES.some((l) => l.code === v)
}
