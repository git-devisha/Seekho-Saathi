import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AppProviders } from '../../AppProviders'
import { clearAllLocalData, profiles, settings } from '../../lib/db'
import { setOnline } from '../../test/utils'
import Onboarding from './Onboarding'

beforeEach(async () => {
  await clearAllLocalData()
  setOnline(false) // registration happens later via sync; nothing hits the network here
})
afterEach(() => setOnline(true))

it('onboards a Kannada class 3 learner with a nickname and avatar', async () => {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={['/onboarding']}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/home" element={<p>HOME</p>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  )

  // Step 1: big native-script language cards.
  expect(screen.getByRole('heading', { name: 'Choose your language' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /ಕನ್ನಡ/ }))

  // UI is now Kannada; step 2 shows class cards.
  expect(screen.getByRole('heading', { name: 'ನೀನು ಯಾವ ತರಗತಿಯಲ್ಲಿ ಇದ್ದೀಯ?' })).toBeInTheDocument()
  expect(document.documentElement.lang).toBe('kn')
  fireEvent.click(screen.getByRole('button', { name: '3ನೇ ತರಗತಿ' }))

  // Step 3: nickname (with the "not your real name" tip), avatar, optional code.
  expect(screen.getByText(/ಪೂರ್ತಿ ನಿಜವಾದ ಹೆಸರು ಬರೆಯಬೇಡ/)).toBeInTheDocument()
  const start = screen.getByRole('button', { name: 'ಶುರು ಮಾಡೋಣ!' })
  expect(start).toBeDisabled()
  fireEvent.change(screen.getByLabelText('ನಿನ್ನ ಮುದ್ದಿನ ಹೆಸರು'), { target: { value: 'Mango' } })
  fireEvent.click(screen.getByLabelText('🐘'))
  fireEvent.change(screen.getByLabelText(/ತರಗತಿ ಕೋಡ್/), { target: { value: 'abc123' } })
  await act(async () => {
    fireEvent.click(start)
  })

  expect(await screen.findByText('HOME')).toBeInTheDocument()
  const [p] = await profiles.all()
  expect(p).toMatchObject({ display_name: 'Mango', avatar: '🐘', class_level: 3, language: 'kn', classroom_code: 'ABC123' })
  expect(p.device_token).toBeUndefined() // registered on next sync
  expect(await settings.get('currentProfile', null)).toBe(p.id)
})

it('back button returns to the previous step', () => {
  render(
    <AppProviders>
      <MemoryRouter initialEntries={['/onboarding']}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  )
  fireEvent.click(screen.getByRole('button', { name: /English/ }))
  expect(screen.getByRole('heading', { name: 'Which class are you in?' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByRole('heading', { name: 'Choose your language' })).toBeInTheDocument()
})
