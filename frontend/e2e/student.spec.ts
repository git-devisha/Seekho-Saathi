import { expect, test } from '@playwright/test'
import { LESSON_ID, onboard } from './helpers'

type Q = { id: string; type: string; answer: string }

test('DoD: Kannada class 3 → maths lesson → tutor → follow-up → practice → progress survives reload', async ({ page, request }) => {
  await onboard(page, 'kn', 'Mango', 'DEMO3K')

  // Maths lesson in Kannada
  await page.locator('a[href="/learn/math"]').click()
  await page.locator(`a[href="/lesson/${LESSON_ID}"]`).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ಹೊರುವಿಕೆಯೊಂದಿಗೆ ಕೂಡಿಸುವುದು')
  await expect(page.locator('html')).toHaveAttribute('lang', 'kn')

  // Ask Saathi with lesson context; type a question
  await page.getByRole('link', { name: 'ಸಾಥಿಯನ್ನು ಕೇಳು' }).click()
  await expect(page).toHaveURL(/\/tutor\?lesson=/)
  await page.getByLabel('ನಿನ್ನ ಪ್ರಶ್ನೆ ಬರೆ').fill('ಹೊರುವಿಕೆ ಎಂದರೇನು?')
  await page.getByRole('button', { name: 'ಕಳುಹಿಸು' }).click()

  // Explanation from the tutor, with source and an answerable follow-up
  const conversation = page.getByRole('list', { name: 'ಸಾಥಿ ಜೊತೆ ಮಾತು' })
  await expect(conversation.locator('li').nth(1)).toContainText('ಹೊರು')
  await expect(conversation).toContainText('ಪಾಠ: ಹೊರುವಿಕೆಯೊಂದಿಗೆ ಕೂಡಿಸುವುದು')
  const pending = page.getByText('ಇದಕ್ಕೆ ಉತ್ತರಿಸು:')
  await expect(pending).toBeVisible()
  const prompt = (await pending.locator('..').textContent())!
  const sum = prompt.match(/(\d+)\s*\+\s*(\d+)/)!
  const answer = String(Number(sum[1]) + Number(sum[2]))

  // Answer the follow-up → feedback
  await page.getByLabel('ನಿನ್ನ ಪ್ರಶ್ನೆ ಬರೆ').fill(answer)
  await page.getByRole('button', { name: 'ಕಳುಹಿಸು' }).click()
  await expect(conversation.getByLabel('ಭೇಷ್! ಇದು ಸರಿ.')).toBeVisible()

  // Practice quiz: answers come from the same curriculum API the app uses
  const lesson = await (await request.get(`/api/curriculum/lessons/${LESSON_ID}?language=kn`)).json()
  await page.goto(`/practice/${LESSON_ID}`)
  const questions = lesson.questions as Q[]
  for (const [i, q] of questions.entries()) {
    await expect(page.getByText(`${i + 1} / ${questions.length}`)).toBeVisible()
    if (q.type === 'mcq') await page.getByRole('button', { name: q.answer, exact: true }).click()
    else {
      await page.getByLabel('ನಿನ್ನ ಉತ್ತರ').fill(q.answer)
      await page.getByRole('button', { name: 'ನೋಡು' }).click()
    }
    await expect(page.getByText('ಭೇಷ್! ಇದು ಸರಿ.')).toBeVisible()
    await page.getByRole('button', { name: i + 1 === questions.length ? /ಮುಗಿಸು/ : /ಮುಂದೆ/ }).click()
  }
  await expect(page.getByRole('heading', { name: 'ನೀನು ಮುಗಿಸಿದೆ!' })).toBeVisible()
  await expect(page.getByRole('img', { name: '3 ರಲ್ಲಿ 3 ನಕ್ಷತ್ರ' })).toBeVisible()

  // Reload → progress is still there (IndexedDB)
  await page.reload()
  await page.getByRole('link', { name: 'ನನ್ನ ನಕ್ಷತ್ರ' }).click()
  await expect(page.getByTestId('total-stars')).toContainText('3')
  await expect(page.getByRole('link', { name: /ಹೊರುವಿಕೆಯೊಂದಿಗೆ ಕೂಡಿಸುವುದು/ })).toBeVisible()
})

test('voice: tapping the mic uses speech recognition, transcript is reviewed before sending', async ({ page }) => {
  // Fake recogniser: the real one needs a microphone. Records how often it was started.
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    w.__sttStarts = 0
    class FakeRecognition {
      lang = ''
      onresult: ((e: unknown) => void) | null = null
      onerror: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() {
        ;(w.__sttStarts as number)++
        w.__sttLang = this.lang
        setTimeout(() => {
          const r = Object.assign([{ transcript: 'what is carrying' }], { isFinal: true })
          this.onresult?.({ results: [r] })
          this.onend?.()
        }, 200)
      }
      stop() {}
      abort() {}
    }
    w.webkitSpeechRecognition = w.SpeechRecognition = FakeRecognition
  })
  await onboard(page, 'en')
  await page.getByRole('link', { name: 'Saathi', exact: true }).click()
  await expect(page.getByText('Tap the mic and talk')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __sttStarts: number }).__sttStarts)).toBe(0) // never auto-starts

  await page.getByRole('button', { name: 'Tap to talk' }).click()
  const box = page.getByLabel('Is this what you said? Fix it, then send.')
  await expect(box).toHaveValue('what is carrying')
  expect(await page.evaluate(() => (window as unknown as { __sttLang: string }).__sttLang)).toBe('en-IN')
  await box.fill('what is carrying in addition?')
  await page.getByRole('button', { name: 'Send' }).click()
  const conversation = page.getByRole('list', { name: 'Talk with Saathi' })
  await expect(conversation.locator('li').first()).toHaveText('what is carrying in addition?')
  await expect(conversation.locator('li').nth(1)).toContainText(/\w+/)
  await expect(conversation).toContainText('From:')
})
