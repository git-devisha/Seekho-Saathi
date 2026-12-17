import { expect, it } from 'vitest'
import { pickVoice } from './tts'

const v = (lang: string) => ({ lang })

it('prefers the exact Indian locale, then any voice of the language, else none', () => {
  expect(pickVoice([v('en-US'), v('kn-IN'), v('kn')], 'kn')).toEqual(v('kn-IN'))
  expect(pickVoice([v('en-US'), v('hi_IN')], 'hi')).toEqual(v('hi_IN'))
  expect(pickVoice([v('en-US'), v('hi')], 'hi')).toEqual(v('hi'))
  expect(pickVoice([v('en-US'), v('hi-IN')], 'kn')).toBeUndefined()
})
