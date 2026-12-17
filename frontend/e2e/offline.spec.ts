import { expect, test } from '@playwright/test'
import { LESSON_ID, onboard } from './helpers'

test('lesson and quiz work offline after the class has been cached', async ({ page, context }) => {
  await onboard(page, 'en')

  await context.setOffline(true)
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible()
  await expect(page.getByText('No internet. Your lessons and practice still work!')).toBeVisible()

  // Client-side navigation only: everything comes from IndexedDB.
  await page.locator('a[href="/learn/math"]').click()
  await page.locator(`a[href="/lesson/${LESSON_ID}"]`).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Adding with carrying')
  await page.getByRole('link', { name: 'Practise' }).click()
  await expect(page.getByText('1 / ')).toBeVisible()

  // q1 is a number question: wrong answer → feedback + hint offered, then the right one.
  await page.getByLabel('Your answer').fill('1')
  await page.getByRole('button', { name: 'Check' }).click()
  await expect(page.getByText('Not quite. Good try!')).toBeVisible()
  await expect(page.getByText('Try one more time.')).toBeVisible()
  await page.getByLabel('Your answer').fill('44')
  await page.getByRole('button', { name: 'Check' }).click()
  await expect(page.getByText('Well done! That is correct.')).toBeVisible()

  // Tutor clearly says the AI is offline and answers from the saved lesson.
  await page.getByRole('link', { name: 'Saathi', exact: true }).click()
  await expect(page.getByText(/AI tutor is resting/)).toBeVisible()
  await page.getByLabel('Type your question').fill('how do I carry?')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('From your saved lesson (AI tutor offline)')).toBeVisible()

  // The answer was queued locally and is shown as waiting to sync.
  await page.getByRole('link', { name: 'My stars' }).click()
  await expect(page.getByText(/saved on this phone/)).toBeVisible()

  // Back online → the outbox drains.
  await context.setOffline(false)
  await expect(page.getByText(/saved on this phone/)).toBeHidden({ timeout: 20_000 })
})
