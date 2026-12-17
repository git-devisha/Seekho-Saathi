import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import LessonPage from '../pages/student/Lesson'
import { renderStudent, seedProfile, setOnline } from '../test/utils'
import { clearAllLocalData } from './db'
import { I18nProvider, LOCALES, translate, useI18n } from './i18n'
import { LANGUAGES } from './languages'

describe('locales', () => {
  const enKeys = Object.keys(LOCALES.en).sort()

  it.each(LANGUAGES.map((l) => l.code).filter((c) => c !== 'en'))('%s has every English key and no extras', (code) => {
    const keys = Object.keys(LOCALES[code]).sort()
    expect(enKeys.filter((k) => !keys.includes(k))).toEqual([])
    expect(keys.filter((k) => !enKeys.includes(k))).toEqual([])
  })

  it.each(LANGUAGES.map((l) => l.code))('%s keeps the same {placeholders} as English', (code) => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
    for (const k of enKeys) expect(vars(LOCALES[code][k]), k).toBe(vars(LOCALES.en[k]))
  })

  it('non-English strings are actually in their script', () => {
    expect(LOCALES.hi['home.askSaathi']).toMatch(/[ऀ-ॿ]/)
    expect(LOCALES.kn['home.askSaathi']).toMatch(/[ಀ-೿]/)
  })
})

describe('translate', () => {
  it('falls back to English for a missing key, then to the key', () => {
    const saved = LOCALES.hi['nav.home']
    delete LOCALES.hi['nav.home']
    try {
      expect(translate('hi', 'nav.home')).toBe('Home')
    } finally {
      LOCALES.hi['nav.home'] = saved
    }
    expect(translate('kn', 'no.such.key')).toBe('no.such.key')
  })
  it('fills variables', () => {
    expect(translate('en', 'home.hello', { name: 'Asha' })).toBe('Hello, Asha!')
    expect(translate('kn', 'common.classN', { n: 3 })).toBe('3ನೇ ತರಗತಿ')
  })
})

function Probe() {
  const { t, setLang } = useI18n()
  return (
    <>
      <p>{t('nav.home')}</p>
      <button onClick={() => setLang('hi')}>hi</button>
      <button onClick={() => setLang('kn')}>kn</button>
    </>
  )
}

describe('language switching', () => {
  it('re-renders immediately and sets <html lang>', () => {
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    )
    expect(screen.getByText('Home')).toBeInTheDocument()
    fireEvent.click(screen.getByText('hi'))
    expect(screen.getByText('घर')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('hi')
    fireEvent.click(screen.getByText('kn'))
    expect(screen.getByText('ಮನೆ')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('kn')
  })

  beforeEach(async () => {
    await clearAllLocalData()
    setOnline(false)
  })

  it('switching language inside a lesson keeps the lesson open and swaps its content', async () => {
    await seedProfile({ language: 'en' })
    renderStudent('/lesson/c3-math-addition-carry', [{ path: '/lesson/:id', element: <LessonPage /> }])
    expect(await screen.findByRole('heading', { name: 'Adding with carrying' })).toBeInTheDocument()
    await act(async () => {
      fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'hi' } })
    })
    expect(await screen.findByRole('heading', { name: 'हासिल वाला जोड़' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('link', { name: /अभ्यास करो/ })).toBeInTheDocument())
    expect(document.documentElement.lang).toBe('hi')
  })
})
