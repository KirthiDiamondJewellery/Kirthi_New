import { describe, expect, it } from 'vitest'
import { doubtAbout, signTime, validateEnquiry, verifyTime } from '@/lib/enquiry'

const good = { name: ' Asha Menon ', phone: '+91 98470 86990', boutique: 'kochi', message: 'A solitaire ring.', context: 'Bespoke consultation', page: '/contact' }

describe('validateEnquiry', () => {
  it('accepts a complete request and tidies it', () => {
    const r = validateEnquiry(good)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.data).toMatchObject({ name: 'Asha Menon', phone: '+919847086990', boutiqueChoice: 'kochi', message: 'A solitaire ring.' })
  })
  it('requires a name and a phone number, and says so plainly', () => {
    const r = validateEnquiry({ name: '', phone: '' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors).toEqual({ name: 'Please give your name.', phone: 'Please give a phone or WhatsApp number.' })
  })
  it('rejects a phone number that is too short or has letters', () => {
    for (const phone of ['12345', 'call me', '98470-abc-990']) {
      const r = validateEnquiry({ ...good, phone })
      expect(r.ok).toBe(false)
    }
  })
  it('accepts Indian numbers written with spaces, dashes and brackets', () => {
    for (const phone of ['98470 86990', '(0484) 234-5678', '+91-98470-86990']) expect(validateEnquiry({ ...good, phone }).ok).toBe(true)
  })
  it('checks an email only when one is given', () => {
    expect(validateEnquiry({ ...good, email: '' }).ok).toBe(true)
    expect(validateEnquiry({ ...good, email: 'not-an-email' }).ok).toBe(false)
    expect(validateEnquiry({ ...good, email: 'a@b.in' }).ok).toBe(true)
  })
  it('limits length so nobody can store a book', () => {
    expect(validateEnquiry({ ...good, message: 'x'.repeat(4001) }).ok).toBe(false)
    expect(validateEnquiry({ ...good, name: 'x'.repeat(121) }).ok).toBe(false)
  })
  it('ignores fields it does not know', () => {
    const r = validateEnquiry({ ...good, status: 'done', notes: 'injected', assignedTo: 1 } as never)
    expect(r.ok && Object.keys(r.data)).not.toContain('status')
  })
})

describe('spam checks that ask nothing of the visitor', () => {
  const secret = 's3cret'
  const about = (input: { website?: string; message?: string }, stamp?: string) => doubtAbout(input, stamp, secret)
  it('an honest form raises no doubt, nor does one left open for days', () => {
    expect(about({ website: '' }, signTime(secret, Date.now() - 10_000))).toBeNull()
    expect(about({}, signTime(secret, Date.now() - 72 * 3600_000))).toBeNull()
  })
  it('signs of a robot are named as such', () => {
    expect(about({ website: 'http://x' }, signTime(secret, Date.now() - 10_000))).toMatchObject({ robot: true })
    expect(about({ message: 'http://a.x http://b.x http://c.x' }, signTime(secret, Date.now() - 10_000))).toMatchObject({ robot: true })
  })
  it('a missing or strange time stamp or a very quick form is noted, and still taken for a person', () => {
    expect(about({}, '')).toMatchObject({ robot: false, reason: expect.stringMatching(/weak connection/) })
    expect(about({}, '123.abc')).toMatchObject({ robot: false, reason: expect.stringMatching(/not one of ours/) })
    expect(about({}, signTime(secret, Date.now() - 500))).toMatchObject({ robot: false, reason: expect.stringMatching(/two seconds/) })
  })
  it('verifyTime returns the time only for a true signature', () => {
    const t = Date.now()
    expect(verifyTime(secret, signTime(secret, t))).toBe(t)
    expect(verifyTime('other', signTime(secret, t))).toBeNull()
    // As many letters as a signature has, and more bytes.
    expect(verifyTime(secret, `${t}.${'é'.repeat(32)}`)).toBeNull()
  })
})
