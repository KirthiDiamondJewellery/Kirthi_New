import { describe, expect, it } from 'vitest'
import { appLink, codeAt, halfMinute, inLetters, whenOf } from '@/lib/oneTimeCode'

/** The key of the examples in both standards. */
const KEY = Buffer.from('12345678901234567890')

describe('a code from an app', () => {
  it('is worked out as RFC 4226 says, appendix D', () => {
    expect(Array.from({ length: 10 }, (_, n) => codeAt(KEY, n))).toEqual(['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'])
  })
  it('is worked out as RFC 6238 says, appendix B, for SHA-1', () => {
    for (const [seconds, code] of [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']] as const) {
      expect(codeAt(KEY, halfMinute(seconds * 1000), 8), String(seconds)).toBe(code)
      expect(codeAt(KEY, halfMinute(seconds * 1000)), String(seconds)).toBe(code.slice(2))
    }
  })
  it('counts half a minute early or late, for a phone whose clock is not quite right, and no longer', () => {
    const now = 1_800_000_000_000, at = halfMinute(now)
    expect([-2, -1, 0, 1, 2].map((off) => whenOf(KEY, codeAt(KEY, at + off), 0, now))).toEqual([null, at - 1, at, at + 1, null])
  })
  it('counts once, and none that is older than the last one does', () => {
    const now = 1_800_000_000_000, at = halfMinute(now)
    expect([-1, 0, 1].map((off) => whenOf(KEY, codeAt(KEY, at + off), at, now))).toEqual([null, null, at + 1])
  })
  it('is six figures and nothing else', () => {
    const now = 1_800_000_000_000, right = codeAt(KEY, halfMinute(now))
    for (const typed of ['', right.slice(1), `${right}0`, ` ${right}`, `${right.slice(0, 5)}é`, '１２３４５６']) expect(whenOf(KEY, typed, 0, now), typed).toBeNull()
  })
})

describe('the key as an app takes it', () => {
  it('is written in letters as RFC 4648 says, section 10, without the signs that only fill it up', () => {
    expect(['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar'].map((t) => inLetters(Buffer.from(t)))).toEqual(['', 'MY', 'MZXQ', 'MZXW6', 'MZXW6YQ', 'MZXW6YTB', 'MZXW6YTBOI'])
    expect(inLetters(KEY)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
  })
  it('stands in a link that names the site and the account, also when an address holds unusual signs', () => {
    const link = appLink('Kirthi admin', 'a+b&c@test.invalid', KEY), read = new URL(link)
    expect(link).toBe('otpauth://totp/Kirthi%20admin:a%2Bb%26c%40test.invalid?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Kirthi%20admin')
    expect([read.searchParams.get('secret'), read.searchParams.get('issuer'), [...read.searchParams].length]).toEqual(['GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 'Kirthi admin', 2])
  })
})
