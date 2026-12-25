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
  it('takes no name that nobody can see, and keeps the invisible signs that belong to a name', () => {
    for (const name of ['   ', '\u200b', '\u00a0\u200e', '\u3164', '\u2060 \u00ad']) expect(validateEnquiry({ ...good, name }), JSON.stringify(name)).toEqual({ ok: false, errors: { name: 'Please give your name.' } })
    // Malayalam writes some letters with one.
    const r = validateEnquiry({ ...good, name: 'അവന്\u200d' })
    expect(r.ok && r.data.name).toBe('അവന്\u200d')
  })
  it('keeps a number that can be dialled from anywhere, and what was typed when that is not the same', () => {
    const kept = (phone: string) => { const r = validateEnquiry({ ...good, phone }); return r.ok ? [r.data.phone, r.data.phoneTyped ?? null] : r.errors.phone }
    expect(kept('+91 98470 86990')).toEqual(['+919847086990', null])
    expect(kept('\u202d+91\u00a098470\u201386990\u202c')).toEqual(['+919847086990', null])
    expect(kept('98470 86990')).toEqual(['+919847086990', '98470 86990'])
    expect(kept('(0484) 234-5678')).toEqual(['+914842345678', '(0484) 234-5678'])
    expect(kept('+971 (0)50 123 4567')).toEqual(['+971501234567', '+971 (0)50 123 4567'])
    expect(kept('\u202a98470 86990 (WhatsApp)\u202c')).toEqual(['+919847086990', '98470 86990 (WhatsApp)'])
  })
  it('sends a number back that nobody could call, and says what to do', () => {
    const says = (phone: string) => { const r = validateEnquiry({ ...good, phone }); return r.ok ? r.data.phone : r.errors.phone }
    for (const phone of ['12345', 'call me', '98470-abc-990', '9847o 86990', '98470 8699', '+91 98470 869901', '484 2345678', '971 50 123 4567']) expect(says(phone), phone).toMatch(/^Please check the phone number\. .*start with 0.*start with \+ and the country code/)
    for (const phone of ['98470 86990, 98470 86991', '+91 98470 86990 +91 98470 86991', '0484 2345678 / 98470 86990', 'Mob. 98470 86990 / 91', '0484 2345678 ext. 5', '+971 50 123 4567 x5']) expect(says(phone), phone).toBe('Please give one phone number only, without an extension.')
  })
  it('checks an email only when one is given', () => {
    expect(validateEnquiry({ ...good, email: '' }).ok).toBe(true)
    expect(validateEnquiry({ ...good, email: 'not-an-email' }).ok).toBe(false)
    expect(validateEnquiry({ ...good, email: 'a@b.in' }).ok).toBe(true)
  })
  it('limits length so nobody can store a book', () => {
    expect(validateEnquiry({ ...good, message: 'x'.repeat(4001) }).ok).toBe(false)
    // A form without JavaScript sends two signs for the end of a line. The visitor made one.
    expect(validateEnquiry({ ...good, message: 'x\r\n'.repeat(2000) }).ok).toBe(true)
    const r = validateEnquiry({ ...good, message: 'x'.repeat(5059) })
    expect(r.ok ? null : r.errors).toEqual({ message: 'Please keep the message to 4,000 characters. It has 5,059 now.' })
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
  })
  it('links to pictures, a missing or strange time stamp or a very quick form are noted, and still taken for a person', () => {
    expect(about({ message: 'http://a.x http://b.x http://c.x' }, signTime(secret, Date.now() - 10_000))).toMatchObject({ robot: false, reason: expect.stringMatching(/links/) })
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
