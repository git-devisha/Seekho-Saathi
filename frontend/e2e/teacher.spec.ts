import { expect, test } from '@playwright/test'
import { TEACHER_EMAIL, TEACHER_PASSWORD } from './helpers'

test('teacher signs in and sees the demo classroom', async ({ page }) => {
  await page.goto('/teacher')
  await expect(page).toHaveURL(/\/teacher\/login/)

  await page.getByLabel('Email').fill(TEACHER_EMAIL)
  await page.getByLabel('Password').fill('wrong-password-123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('not correct')

  await page.getByLabel('Password').fill(TEACHER_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Classrooms' })).toBeVisible()
  const room = page.getByRole('link', { name: /Class 3 \(Demo\)/ })
  await expect(room).toContainText('DEMO3K')

  await room.click()
  await expect(page.getByRole('tab', { name: 'Students' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'Analytics' }).click()
  // Either real numbers or the honest empty state — never fabricated data.
  await expect(page.getByText(/No learning activity yet|Subject mastery/)).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/teacher\/login/)
})
