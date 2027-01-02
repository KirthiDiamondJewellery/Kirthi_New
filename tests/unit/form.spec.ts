import { describe, expect, it } from 'vitest'
import { checkForm, checkPan, readForm } from '@/lib/orders/form'
import { open, seal, termsSign } from '@/lib/orders/seal'
import { STATES } from '@/lib/states'
import { CALICUT, KOCHI, NOW } from '../shop'

describe('the hidden value of the form', () => {
  const x = { mode: 'live' as const, piece: 7, token: 'a'.repeat(40), from: 'b'.repeat(40), paise: 24610000, at: NOW.getTime() }, secret = 'made up'
  const ours = seal(x, secret)
  it('carries the address, the origin, the price and the time, and only the site can write it', () => {
    expect(open(ours, x, secret)).toEqual({ token: x.token, from: x.from, paise: x.paise, at: x.at })
    expect(ours).toMatch(/^v1\.a{40}\.b{40}\.24610000\.1798266600000\.[0-9a-f]{64}$/)
    expect(open(seal({ ...x, from: null }, secret), x, secret)).toMatchObject({ from: null })
  })
  it('carries a sign of the terms that stood there as well', () => {
    const terms = termsSign('Terms'), own = seal({ ...x, terms }, secret)
    expect([open(own, x, secret), open(own.replace(terms, termsSign('Others')), x, secret), open(own.replace(`.${terms}`, ''), x, secret)]).toEqual([{ token: x.token, from: x.from, paise: x.paise, at: x.at, terms }, null, null])
  })
  it('makes a new address where none is given, another one each time', () => {
    const [a, b] = [1, 2].map(() => open(seal({ ...x, token: null }, secret), x, secret)!.token)
    expect(a).toMatch(/^[0-9a-f]{40}$/)
    expect(a).not.toBe(b)
  })
  it('counts for this piece, in this mode, and with the key it was made with', () => {
    expect([open(ours, { ...x, piece: 8 }, secret), open(ours, { ...x, mode: 'test' }, secret), open(ours, x, 'another')]).toEqual([null, null, null])
  })
  it('is not taken when anything in it was changed: price, origin, address, time, or any one character', () => {
    const [v, token, from, paise, at, sign] = ours.split('.')
    const changed = [[v, token, from, '100', at, sign], [v, token, 'c'.repeat(40), paise, at, sign], [v, token, '-', paise, at, sign], [v, 'c'.repeat(40), from, paise, at, sign], [v, token, from, paise, `${x.at + 1}`, sign], ['v2', token, from, paise, at, sign], [v, token, from, paise, at], [v, token, from, paise, at, sign, 'x']].map((p) => p.join('.'))
    const one = [...ours].map((c, i) => `${ours.slice(0, i)}${c === '0' ? '1' : '0'}${ours.slice(i + 1)}`)
    for (const text of [...changed, ...one, '', 'v1', 'undefined', `${ours} `, ours.toUpperCase(), '\u0d05'.repeat(64)]) expect(open(text, x, secret), text).toBeNull()
  })
})

const KEPT = { mode: 'live' as const, madeToOrder: false, needsPan: false, ways: ['courier', 'collect'] as ('courier' | 'collect')[], boutiques: [KOCHI, CALICUT], now: NOW }
/** What somebody types who has a courier sent to his own door. */
const SENT = { name: 'Anitha Menon', email: 'anitha@test.invalid', phone: '+91 98470 12345', reach: 'after six', delivery: 'courier', who: 'self', addressLine: '12 Marine Drive', locality: 'Ernakulam', landmark: 'behind the school', pin: '682 031', town: 'Kochi', state: '32', wishes: 'Ring twice', agree: 'on' }
const COLLECTED = { name: 'Anitha Menon', email: 'anitha@test.invalid', phone: '098470 12345', delivery: 'collect', boutique: '2', ownAddress: '12 Marine Drive\nKochi 682031', state: '32', agree: 'on' }
const PAN = { pan: 'abcpe 1234 f', bornDay: '5', bornMonth: '7', bornYear: '1980' }
type Typed = Record<string, string | undefined>
const check = (typed: Typed, x: Partial<typeof KEPT> = {}) => checkForm(Object.fromEntries(Object.entries(typed).filter((e): e is [string, string] => e[1] !== undefined)), { ...KEPT, ...x })
const errors = (typed: Typed, x?: Partial<typeof KEPT>) => { const r = check(typed, x); return 'errors' in r ? r.errors : {} }
const data = (typed: Typed, x?: Partial<typeof KEPT>) => { const r = check(typed, x); return 'data' in r ? r.data : r.errors }

describe('the form', () => {
  it('is good when everything that is needed is there, and gives every box of the order', () => {
    expect(data(SENT)).toEqual({
      buyerName: 'Anitha Menon', buyerEmail: 'anitha@test.invalid', buyerPhone: '+91 98470 12345', phoneClean: '919847012345', reach: 'after six', delivery: 'courier', collectAt: null, otherCollects: null, ownAddress: null,
      addressLine: '12 Marine Drive', locality: 'Ernakulam', landmark: 'behind the school', pin: '682031', town: 'Kochi', stateCode: '32', recipientName: null, recipientPhone: null, wishes: 'Ring twice',
    })
    expect(data(COLLECTED)).toMatchObject({ phoneClean: '919847012345', delivery: 'collect', collectAt: 2, ownAddress: '12 Marine Drive\nKochi 682031', stateCode: '32', addressLine: null, pin: null, town: null, reach: null })
  })
  it('names everything that is missing at once, in the order of the page', () => {
    expect(errors({})).toEqual({
      name: 'Please tell us your name.', email: 'Please give us your e-mail address.', phone: 'Please give us your phone number.', delivery: 'Please choose how you want to receive the piece.',
      state: 'Please choose the State.', agree: 'Please read the terms and tick the box if you agree.',
    })
    expect(Object.keys(errors({ delivery: 'courier', who: 'other' }, { madeToOrder: true, needsPan: true }))).toEqual(['name', 'email', 'phone', 'recipientName', 'recipientPhone', 'ownAddress', 'addressLine', 'locality', 'pin', 'town', 'state', 'wishes', 'pan', 'bornDay', 'agree', 'agreeMade'])
    expect(errors({ delivery: 'courier' })).toMatchObject({ addressLine: 'Please tell us the house or flat, and the street.', locality: 'Please tell us the area or locality.', pin: 'Please give us the PIN code.', town: 'Please tell us the town or city.' })
    expect(errors({ delivery: 'collect' })).toMatchObject({ boutique: 'Please choose the boutique where you collect it.', ownAddress: 'Please give us your own address. It goes on the bill.' })
  })
  it('keeps every name as it is: one letter, points, Malayalam with its joiners, line breaks made to spaces', () => {
    for (const name of ['V', 'V. S. Achuthanandan', 'അനിത മേനോൻ', 'അനിതാ മേനോന്‍', 'José O’Neill-Nair', 'x'.repeat(200)]) expect(data({ ...SENT, name })).toMatchObject({ buyerName: name })
    expect(data({ ...SENT, name: ' Anitha\r\nMenon\t ' })).toMatchObject({ buyerName: 'Anitha Menon' })
    // Nothing that anybody could see.
    for (const name of [' ', '\u200b\u2060', '\u3164']) expect(errors({ ...SENT, name })).toEqual({ name: 'Please tell us your name.' })
    expect(errors({ ...SENT, name: 'x'.repeat(201) })).toEqual({ name: 'Please shorten the name to 200 characters.' })
  })
  it('takes a telephone number as people write it, from India and from the Gulf', () => {
    for (const [phone, clean] of [['+91 98470 12345', '919847012345'], ['098470 12345', '919847012345'], ['9847012345', '919847012345'], ['0091 98470-12345', '919847012345'], ['+971 50 123 4567', '971501234567'], ['00974 5512 3456', '97455123456'], ['0484 2345678', '914842345678'], ['\u202a+91 98470 12345\u202c', '919847012345']]) expect(data({ ...SENT, phone })).toMatchObject({ phoneClean: clean })
    for (const phone of ['98470', '12345678', 'call me', '+91 98470 1234']) expect(errors({ ...SENT, phone })).toEqual({ phone: 'This phone number does not look complete. Please check it.' })
    expect(errors({ ...SENT, phone: '98470 12345 / 98470 54321' })).toEqual({ phone: 'Please give one phone number only, without an extension.' })
  })
  it('sees an e-mail address that cannot be one', () => {
    for (const email of ['anitha', 'anitha@', 'anitha@test', '@test.invalid', 'a b@test.invalid', 'a@b@test.invalid', 'a@test..invalid', 'a@test.invalid.', 'a@test.invalid,b@test.invalid', 'Anitha <a@test.invalid>', `${'x'.repeat(150)}@test.invalid`]) expect(errors({ ...SENT, email }), email).toEqual({ email: 'This e-mail address does not look complete. Please check it.' })
    expect(data({ ...SENT, email: ' Anitha.M@Test.invalid ' })).toMatchObject({ buyerEmail: 'Anitha.M@Test.invalid' })
  })
  it('asks once about an address that looks like a slip, and takes it when it comes again', () => {
    for (const email of ['anitha@gmial.com', 'anitha@gamil.com', 'anitha@gmail.con', 'anitha@gmail.co', 'anitha@yaho.com', 'anitha@hotmial.com', 'Anitha@Gmail.Con', 'anitha@test.cmo']) {
      const first = errors({ ...SENT, email })
      expect(first, email).toEqual({ email: `Is ${email} right? If it is, press Continue again.` })
      expect(data({ ...SENT, email, sure: `${email}|682031/32` })).toMatchObject({ buyerEmail: email })
      // Another slip is another question.
      expect(errors({ ...SENT, email: `x${email}`, sure: `${email}|682031/32` })).toEqual({ email: `Is x${email} right? If it is, press Continue again.` })
    }
    for (const email of ['a@gmail.com', 'a@googlemail.com', 'a@yahoo.com', 'a@yahoo.co.in', 'a@ymail.com', 'a@hotmail.com', 'a@outlook.com', 'a@rediffmail.com', 'a@icloud.com', 'a@omantel.net.om', 'a@company.co']) expect(errors({ ...SENT, email }), email).toEqual({})
  })
  it('asks once about a State that does not fit the PIN code, and takes it when both come again', () => {
    const both = 'The PIN code and the State do not fit together. Please check both. If they are right, press Continue again.'
    expect(errors({ ...SENT, pin: '560001' })).toEqual({ state: both })
    expect(data({ ...SENT, pin: '560 001', sure: 'x@test.invalid|560001/32' })).toMatchObject({ pin: '560001', stateCode: '32' })
    expect(errors({ ...SENT, pin: '560002', sure: 'x@test.invalid|560001/32' })).toEqual({ state: both })
    // Mahe lies in the middle of Kerala and belongs to Puducherry.
    expect([errors({ ...SENT, pin: '673310', state: '34' }), errors({ ...SENT, pin: '682 024' })]).toEqual([{}, {}])
    // Nobody who collects his piece gives a PIN code.
    expect(errors({ ...COLLECTED, state: '29' })).toEqual({})
    for (const pin of ['68203', '6820311', '082031', 'Kochi']) expect(errors({ ...SENT, pin })).toEqual({ pin: 'A PIN code in India has six digits. Please check it.' })
    // A phone that writes in Malayalam or Hindi has its own figures. The telephone number is taken with them, and so is the PIN code.
    expect(data({ ...SENT, phone: '൯൮൪൭൦ ൧൨൩൪൫', pin: '൬൮൨ ൦൩൧' })).toMatchObject({ phoneClean: '919847012345', pin: '682031' })
    for (const state of ['', '99', 'Kerala']) expect(errors({ ...SENT, state })).toEqual({ state: 'Please choose the State.' })
    for (const { code } of STATES) expect(check({ ...COLLECTED, state: code })).toHaveProperty('data')
  })
  it('knows who receives it, and wants an Indian mobile number of somebody else', () => {
    const other = { ...SENT, who: 'other', recipientName: 'Deepa Nair', recipientPhone: '94470 11111', ownAddress: 'Flat 9, Dubai Marina, Dubai' }
    expect(data(other)).toMatchObject({ recipientName: 'Deepa Nair', recipientPhone: '+91 94470 11111', ownAddress: 'Flat 9, Dubai Marina, Dubai' })
    for (const recipientPhone of ['', '+971 50 123 4567', '0484 2345678', '94470']) expect(errors({ ...other, recipientPhone })).toEqual({ recipientPhone: 'Please give us an Indian mobile number of the person who receives it, ten digits.' })
    expect(errors({ ...other, recipientName: '', ownAddress: '' })).toEqual({ recipientName: 'Please tell us who will receive the piece.', ownAddress: 'Please give us your own address. It goes on the bill.' })
    // Without script every part of the form is seen. What does not belong to the choice is left out, and nothing is wanted there.
    expect(data({ ...other, who: undefined, recipientPhone: 'x' })).toMatchObject({ recipientName: null, recipientPhone: null, ownAddress: null })
    expect(data({ ...other, ...COLLECTED, otherCollects: 'Deepa Nair', wishes: 'Ring twice' })).toMatchObject({ recipientName: null, addressLine: null, landmark: null, wishes: null, otherCollects: 'Deepa Nair' })
  })
  it('takes only a way that this piece can go, and a boutique that we have', () => {
    expect(errors(SENT, { ways: ['collect'] })).toEqual({ delivery: 'Please choose how you want to receive the piece.' })
    expect(check(COLLECTED, { ways: ['collect'] })).toHaveProperty('data')
    for (const boutique of ['', '3', '2x', '-1']) expect(errors({ ...COLLECTED, boutique })).toEqual({ boutique: 'Please choose the boutique where you collect it.' })
  })
  it('cuts nothing in silence', () => {
    const long = (n: number) => 'x'.repeat(n + 1), too = (n: number) => `Please shorten this to ${n} characters.`
    expect(errors({ ...SENT, reach: long(120), addressLine: long(200), locality: long(120), landmark: long(120), town: long(80), wishes: long(2000) })).toEqual({ reach: too(120), addressLine: too(200), locality: too(120), landmark: too(120), town: too(80), wishes: 'Please shorten this to 2,000 characters.' })
    expect(errors({ ...COLLECTED, otherCollects: long(200), ownAddress: long(300) })).toEqual({ otherCollects: 'Please shorten the name to 200 characters.', ownAddress: too(300) })
    expect(errors({ ...SENT, who: 'other', recipientName: long(200), recipientPhone: '9447011111', ownAddress: 'x' })).toEqual({ recipientName: 'Please shorten the name to 200 characters.' })
    // An address keeps its lines, and nothing gets through that cannot be stored.
    expect(data({ ...COLLECTED, ownAddress: 'Flat 9\r\n  Dubai Marina\u0000\n\n\nDubai ' })).toMatchObject({ ownAddress: 'Flat 9\nDubai Marina\n\nDubai' })
  })
  it('wants size and wishes for a piece that is made, and the second tick', () => {
    const made = { madeToOrder: true }
    expect(errors({ ...SENT, wishes: ' ' }, made)).toEqual({ wishes: 'Please tell us the size, or write that you are not sure.', agreeMade: 'Please read this and tick the box if you agree.' })
    expect(data({ ...COLLECTED, wishes: 'Size 14\nthinner than on the photograph', agreeMade: 'on' }, made)).toMatchObject({ wishes: 'Size 14\nthinner than on the photograph' })
    expect(errors({ ...SENT, agree: 'yes' })).toEqual({ agree: 'Please read the terms and tick the box if you agree.' })
  })
  it('never puts a PAN or a day of birth among the boxes of the order', () => {
    const r = check({ ...SENT, ...PAN, panOther: 'on', panName: 'Anitha K Menon' }, { needsPan: true })
    expect(r).toMatchObject({ data: { panTail: '234F', panName: 'Anitha K Menon' }, secret: { pan: 'ABCPE1234F', born: '1980-07-05' } })
    expect(JSON.stringify((r as { data: unknown }).data)).not.toMatch(/ABCPE|1980/)
    // Where none is needed, none is looked at.
    expect(check({ ...SENT, pan: 'nonsense' })).not.toHaveProperty('secret')
    expect(data({ ...SENT, pan: 'nonsense' })).not.toHaveProperty('panTail')
  })
  it('reads what a browser sends, and nothing but words', () => {
    const form = new FormData(); form.set('name', 'Anitha'); form.set('file', new Blob(['x']), 'x.txt')
    expect(readForm(form)).toEqual({ name: 'Anitha' })
  })
})

describe('the PAN, on the form and later on the page of the order', () => {
  const says = (typed: Typed, now = NOW) => { const r = checkPan(Object.fromEntries(Object.entries({ ...PAN, ...typed }).filter((e): e is [string, string] => e[1] !== undefined)), { limit: '₹2,00,000', now }); return 'errors' in r ? r.errors : {} }
  it('has five letters, four digits and one letter, and is one of a person', () => {
    expect(says({ pan: '' })).toEqual({ pan: 'Please give us your PAN. The law asks for it when an order comes to more than ₹2,00,000.' })
    for (const pan of ['ABCPE1234', 'ABCPE12345', '1BCPE1234F', 'ABCPE1234FF', 'ABCP']) expect(says({ pan }), pan).toEqual({ pan: 'A PAN has five letters, four digits and one letter. Please check it.' })
    for (const fourth of 'CHFATBLJG') expect(says({ pan: `ABC${fourth}E1234F` })).toEqual({ pan: 'This is not the PAN of a person. Online we sell to private buyers only. Please write to us.' })
    expect(says({ pan: ' abc pe\u200b1234-f ' })).toEqual({})
    expect(says({ pan: 'ABCPE१२३४F', bornDay: '൫', bornMonth: '൭', bornYear: '൧൯൮൦' })).toEqual({})
  })
  it('wants the name on the card when it is written differently', () => {
    expect(says({ panOther: 'on' })).toEqual({ panName: 'Please write the name as it stands on the card.' })
    expect(says({ panOther: 'on', panName: 'x'.repeat(201) })).toEqual({ panName: 'Please shorten the name to 200 characters.' })
    expect(checkPan({ ...PAN, panName: 'left over' }, { limit: '', now: NOW })).toMatchObject({ data: { panName: null } })
  })
  it('wants a day that there was, of somebody who is 18 today in India', () => {
    expect(says({ bornDay: '', bornMonth: ' ', bornYear: undefined })).toEqual({ bornDay: 'Please give us your date of birth.' })
    for (const [bornDay, bornMonth, bornYear] of [['31', '2', '1980'], ['29', '2', '1981'], ['5', '13', '1980'], ['5', '7', '80'], ['5', '', '1980'], ['x', '7', '1980'], ['0', '7', '1980'], ['5', '7', '1880'], ['5', '7', '2980'], ['1e0', '7', '1980']]) expect(says({ bornDay, bornMonth, bornYear }), [bornDay, bornMonth, bornYear].join('.')).toEqual({ bornDay: 'Please check the date.' })
    const born = (bornDay: string, bornMonth: string, bornYear: string, now?: string) => says({ bornDay, bornMonth, bornYear }, now ? new Date(now) : NOW)
    const young = { bornDay: 'Buyers here are 18 or older. Please ask a boutique.' }
    expect([born('26', '12', '2008'), born('27', '12', '2008'), born('29', '02', '1980')]).toEqual([{}, young, {}])
    // In India the birthday has begun, in Greenwich it has not.
    expect([born('27', '12', '2008', '2026-12-26T18:29:00Z'), born('27', '12', '2008', '2026-12-26T18:31:00Z')]).toEqual([young, {}])
    // Born on a 29 February: 18 on 1 March.
    expect([born('29', '2', '2008', '2026-02-28T12:00:00Z'), born('29', '2', '2008', '2026-03-01T12:00:00Z')]).toEqual([young, {}])
  })
})
