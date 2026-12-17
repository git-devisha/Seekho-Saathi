import { expect, test } from '@playwright/test'
import { LESSON_ID, noHorizontalScroll, onboard } from './helpers'

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })

test('no horizontal scroll at 360px on the main screens', async ({ page }) => {
  await page.goto('/onboarding')
  await noHorizontalScroll(page)

  await onboard(page, 'kn')
  await noHorizontalScroll(page)

  for (const path of [`/lesson/${LESSON_ID}`, `/practice/${LESSON_ID}`, '/tutor', '/progress', '/settings', '/learn/math']) {
    await page.goto(path)
    await expect(page.locator('main')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await noHorizontalScroll(page)
  }

  await page.goto('/teacher/login')
  await expect(page.getByRole('button')).not.toHaveCount(0)
  await noHorizontalScroll(page)
})
