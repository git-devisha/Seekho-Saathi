import { describe, expect, it } from 'vitest'
import { makeLesson } from '../test/utils'
import { evaluateAnswer, normalize, starsFor } from './evaluate'

const [numQ, mcqQ] = makeLesson('en').questions

describe('normalize (mirrors backend)', () => {
  it('trims, lowercases and collapses spaces', () => {
    expect(normalize('  Big   RED\tApple ')).toBe('big red apple')
  })
  it('strips trailing punctuation (sentence answers)', () => {
    expect(normalize('I am fine, thank you.')).toBe('i am fine, thank you')
    expect(normalize('  Yes!! ')).toBe('yes')
    expect(normalize('मैं ठीक हूँ।')).toBe('मैं ठीक हूँ')
    expect(normalize('ಹೌದು ॥')).toBe('ಹೌದು')
    expect(normalize('What?')).toBe('what')
    expect(normalize('3.5')).toBe('3.5')
  })
  it('converts Devanagari and Kannada digits to ASCII', () => {
    expect(normalize('४२')).toBe('42')
    expect(normalize('೪೨')).toBe('42')
    expect(normalize('१०९ ೦')).toBe('109 0')
  })
})

describe('evaluateAnswer', () => {
  it('accepts the answer and accepted_answers, any digit script', () => {
    expect(evaluateAnswer(numQ, '42')).toEqual({ correct: true })
    expect(evaluateAnswer(numQ, ' 42 ')).toEqual({ correct: true })
    expect(evaluateAnswer(numQ, '೪೨')).toEqual({ correct: true })
    expect(evaluateAnswer(numQ, '४२')).toEqual({ correct: true })
  })
  it('matches a known misconception', () => {
    expect(evaluateAnswer(numQ, '32')).toEqual({
      correct: false,
      misconception: { label: 'forgot-to-carry', explanation: 'You forgot to carry the 1.' },
    })
  })
  it('plain wrong answer has no misconception', () => {
    expect(evaluateAnswer(numQ, '50')).toEqual({ correct: false })
    expect(evaluateAnswer(numQ, '')).toEqual({ correct: false })
  })
  it('works for mcq options', () => {
    expect(evaluateAnswer(mcqQ, '42').correct).toBe(true)
    expect(evaluateAnswer(mcqQ, '312').correct).toBe(false)
  })
  it('is case-insensitive for text answers', () => {
    const q = { ...numQ, type: 'text' as const, answer: 'Mango', accepted_answers: ['aam'], misconceptions: [] }
    expect(evaluateAnswer(q, 'MANGO').correct).toBe(true)
    expect(evaluateAnswer(q, 'Aam').correct).toBe(true)
    const s = { ...q, answer: 'I am fine, thank you.', accepted_answers: [] }
    expect(evaluateAnswer(s, 'i am fine, thank you').correct).toBe(true)
    expect(evaluateAnswer(s, 'I am  fine, thank you!').correct).toBe(true)
  })
})

describe('starsFor', () => {
  it('gives 3/2/1 stars by first-try accuracy', () => {
    expect(starsFor(5, 5)).toBe(3)
    expect(starsFor(3, 5)).toBe(2)
    expect(starsFor(0, 5)).toBe(1)
    expect(starsFor(0, 0)).toBe(0)
  })
})
