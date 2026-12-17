import { expect, type Page } from '@playwright/test'

export const TEACHER_EMAIL = process.env.E2E_TEACHER_EMAIL ?? 'teacher@demo.local'
export const TEACHER_PASSWORD = process.env.E2E_TEACHER_PASSWORD ?? 'change-me-demo-123'
export const LESSON_ID = 'c3-math-addition-carry'

const UI = {
  kn: { lang: 'ಕನ್ನಡ', cls: '3ನೇ ತರಗತಿ', nick: 'ನಿನ್ನ ಮುದ್ದಿನ ಹೆಸರು', code: /ತರಗತಿ ಕೋಡ್/, start: 'ಶುರು ಮಾಡೋಣ!', hello: /ನಮಸ್ಕಾರ/ },
  en: { lang: 'English', cls: 'Class 3', nick: 'Your nickname', code: /Class code/, start: "Let's start!", hello: /Hello/ },
}

/** Fresh browser context → onboarding → home with lessons cached. */
export async function onboard(page: Page, lang: 'kn' | 'en', name = 'Mango', code?: string) {
  const ui = UI[lang]
  await page.goto('/')
  await expect(page).toHaveURL(/\/onboarding/)
  await page.getByRole('button', { name: ui.lang, exact: false }).first().click()
  await page.getByRole('button', { name: ui.cls }).click()
  await page.getByLabel(ui.nick).fill(name)
  if (code) await page.getByLabel(ui.code).fill(code)
  await page.getByRole('button', { name: ui.start }).click()
  await expect(page).toHaveURL(/\/home/)
  await expect(page.getByRole('heading', { name: ui.hello })).toBeVisible()
  // Subject cards appear once the class bundle is fetched and cached in IndexedDB.
  await expect(page.locator('a[href="/learn/math"]')).toBeVisible()
}

export async function noHorizontalScroll(page: Page) {
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
  expect(sw, `page is ${sw}px wide in a ${cw}px viewport`).toBeLessThanOrEqual(cw)
}
