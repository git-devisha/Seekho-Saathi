import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAllLocalData, outbox } from '../../lib/db'
import type { SpeechToText, SttHandlers } from '../../lib/voice/stt'
import { renderStudent, seedProfile, setOnline } from '../../test/utils'
import Tutor from './Tutor'

beforeEach(async () => {
  await clearAllLocalData()
  setOnline(false)
})
afterEach(() => setOnline(true))

describe('Tutor screen', () => {
  it('explains in the child’s language that talking is unsupported and falls back to typing', async () => {
    // jsdom has no (webkit)SpeechRecognition — the real adapter reports unsupported.
    const profile = await seedProfile({ language: 'kn' })
    renderStudent('/tutor?lesson=c3-math-addition-carry', [{ path: '/tutor', element: <Tutor /> }])

    expect(await screen.findByTestId('stt-unsupported')).toHaveTextContent('ದಯವಿಟ್ಟು ಬರೆದು ಕೇಳು')
    // Tapping the mic does not record; it shows the not-supported status instead.
    fireEvent.click(screen.getByRole('button', { name: 'ಮಾತನಾಡಲು ಒತ್ತು' }))
    expect(screen.getByText('ಇಲ್ಲಿ ಮಾತನಾಡಿ ಕೇಳಲು ಆಗುವುದಿಲ್ಲ. ದಯವಿಟ್ಟು ಬರೆ.')).toBeInTheDocument()

    // Typing works, and offline the answer comes from the cached lesson, clearly labelled.
    const box = screen.getByLabelText('ನಿನ್ನ ಪ್ರಶ್ನೆ ಬರೆ')
    fireEvent.change(box, { target: { value: 'ಹಾಸಿಲು ಎಂದರೇನು?' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'ಕಳುಹಿಸು' }))
    })
    expect(await screen.findByText(/AI ಶಿಕ್ಷಕ ಆಫ್‌ಲೈನ್/)).toBeInTheDocument()
    expect(screen.getByText(/ಬಿಡಿಗಳ ಮೊತ್ತ ಹತ್ತಕ್ಕಿಂತ/)).toBeInTheDocument()
    // Follow-up question is answerable: answer it wrongly with the misconception.
    expect(screen.getByText('ಇದಕ್ಕೆ ಉತ್ತರಿಸು:')).toBeInTheDocument()
    fireEvent.change(box, { target: { value: '೩೨' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'ಕಳುಹಿಸು' }))
    })
    expect(await screen.findByText(/You forgot to carry the 1/)).toBeInTheDocument()
    // Offline tutor turns are queued for sync.
    expect((await outbox.forStudent(profile.id)).some((e) => e.type === 'tutor_turn')).toBe(true)
  })

  it('never starts the mic by itself; a tap records and the transcript is editable before sending', async () => {
    await seedProfile({ language: 'en' })
    let handlers: SttHandlers | undefined
    const fake: SpeechToText = {
      isSupported: () => true,
      start: vi.fn((_lang, h: SttHandlers) => {
        handlers = h
      }),
      stop: vi.fn(),
      abort: vi.fn(),
    }
    renderStudent('/tutor', [{ path: '/tutor', element: <Tutor sttOverride={fake} /> }])
    await screen.findByText(/Tap the mic and talk/)
    expect(fake.start).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Tap to talk' }))
    expect(fake.start).toHaveBeenCalledWith('en', expect.anything())
    expect(screen.getByText('I am listening…')).toBeInTheDocument()

    act(() => handlers!.onPartial('what is'))
    act(() => handlers!.onFinal('what is carying'))
    const box = screen.getByLabelText('Is this what you said? Fix it, then send.') as HTMLTextAreaElement
    expect(box.value).toBe('what is carying')
    fireEvent.change(box, { target: { value: 'what is carrying' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    })
    expect(await screen.findByText('what is carrying', { selector: 'li' })).toBeInTheDocument()
    expect(await screen.findByText(/From your saved lesson/)).toBeInTheDocument()
  })

  it('shows a retryable error when microphone permission is denied', async () => {
    await seedProfile({ language: 'hi' })
    let handlers: SttHandlers | undefined
    const fake: SpeechToText = { isSupported: () => true, start: (_l, h) => void (handlers = h), stop() {}, abort() {} }
    renderStudent('/tutor', [{ path: '/tutor', element: <Tutor sttOverride={fake} /> }])
    fireEvent.click(await screen.findByRole('button', { name: 'बोलने के लिए दबाओ' }))
    act(() => handlers!.onError('permission'))
    expect(screen.getByText(/माइक की अनुमति/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'फिर से कोशिश करो' }))
    expect(screen.getByText('मैं सुन रहा हूँ…')).toBeInTheDocument()
  })
})
