import { getPayload, type Payload } from 'payload'
import { createElement } from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { TERMS } from '@/lib/orders/texts'
import type { FormState, Order, Piece, Selling } from '@/lib/orders/contract'
import config from '@/payload.config'
import { aHouse, draw, each, loose, TRIAL, words } from '../draw'
import { aPiece, COLLECT, days, later, NOW, orderFor } from '../shop'

/** The form of a piece: when it is there, what it asks, what it says when it is not, and what an earlier order brings along (13.3 to 13.5). */
const madeNew = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath: () => {}, refresh: madeNew }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const sealed = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock('@/lib/orders/seal', () => ({ seal: (x: Record<string, unknown>) => { sealed.push(x); return `v1.${x.token ?? 'c'.repeat(40)}.-.1.1.x` }, open: () => null, termsSign: (text: string) => `sign of: ${text}` }))
let payload: Payload, house: Awaited<ReturnType<typeof aHouse>>, n = 0
const setUp = (data: Partial<Selling>) => payload.updateGlobal({ slug: 'selling', data: data as never, context: { internal: true } })
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  payload = await getPayload({ config: await config }); house = await aHouse(payload)
}, 120_000)
beforeEach(() => { for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v) })
afterAll(async () => { vi.useRealTimers(); vi.unstubAllEnvs(); await payload.db.destroy?.() })

const aRing = async (x: Partial<Piece> = {}) => { const { id: _, slug: __, ...ring } = aPiece({ liesAt: house.kochi, huid: `FP${`${++n}`.padStart(4, '0')}`, ...x }), slug = `form-${n}`; return { id: (await house.make('pieces', { ...ring, slug })) as number, slug } }
const row = async (piece: number, x: Partial<Order> = {}) => {
  const { pieceCopyOf } = await import('@/lib/orders/quote'), doc = (await payload.findByID({ collection: 'pieces', id: piece, depth: 0 })) as Piece
  return (await payload.create({ collection: 'orders', data: { ...orderFor(piece, { mode: 'test', needsPan: true, pieceCopy: pieceCopyOf(doc, { s: { deliveryDays: 14 } as Selling }), priceCopy: { total: 24610000, lines: [{ label: 'Price before GST', paise: 23893204 }], taxable: 23893204, gst: 716796, gstPercent: 3, fixed: true, gold: null }, ...x }) } as never, showHiddenFields: true })) as unknown as Order
}
/** The page at this address, or where it leads. */
async function page(slug: string, from?: string) {
  sealed.length = 0
  const { default: Page } = await import('@/app/(frontend)/buy/[slug]/page')
  const html = await Page({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({ from }) }).then((x) => draw(x), (e) => { if (!e?.digest) throw e; return e.digest as string })
  if (/^NEXT/.test(html)) return { to: html.split(';')[2] ?? html, html, form: false, values: {} as Record<string, string> }
  const form = html.slice(html.indexOf('<form'), html.indexOf('</form>')), tags = [...form.matchAll(/<(input|textarea|select)([^>]*)>([^<]*)/g)].map((m) => ({ tag: m[1], at: m[2], inside: m[3], name: /name="([^"]*)"/.exec(m[2])?.[1] ?? '', type: /type="([^"]*)"/.exec(m[2])?.[1] }))
  const values = Object.fromEntries(tags.flatMap(({ tag, at, inside, name, type }) => { const v = tag === 'textarea' ? inside.trim() : tag === 'select' ? (/<option value="([^"]*)" selected/.exec(form)?.[1] ?? '') : (/ value="([^"]*)"/.exec(at)?.[1] ?? ''); return !v || type === 'hidden' || (type === 'radio' && !at.includes('checked')) ? [] : [[name, v]] }))
  return { to: null, html, form: html.includes('<form'), asks: [...new Set(tags.filter((t) => t.type !== 'hidden' && t.name !== 'website').map((t) => t.name))], values, ticked: tags.filter((t) => t.type === 'checkbox' && t.at.includes('checked')).map((t) => t.name), h1: each(html, 'h1'), says: each(html, 'p', 'class="says"'), buttons: each(html, 'button').concat(each(html, 'a', 'class="btn')), text: words(html), loose: loose(html), seal: sealed[0] }
}
const COURIER = ['name', 'email', 'phone', 'reach', 'delivery', 'boutique', 'otherCollects', 'who', 'recipientName', 'recipientPhone', 'ownAddress', 'addressLine', 'locality', 'landmark', 'pin', 'town', 'state', 'wishes'], PAN = ['pan', 'panOther', 'panName', 'bornDay', 'bornMonth', 'bornYear']

describe('the form', () => {
  it('asks what is needed for a ready piece, says what applies, and has nothing ticked', async () => {
    const { slug, id } = await aRing({ certificateLab: 'IGI' as never, certificateNumber: '700000001' }), p = await page(slug)
    expect(p).toMatchObject({ h1: ['Order Lotus ring'], asks: [...COURIER, ...PAN, 'agree'], ticked: [], loose: [], buttons: ['Continue'], values: {} })
    const [first, ...states] = each(p.html, 'option'); expect([first, states.length, states]).toEqual(['Please choose', 36, [...states].sort()])
    for (const said of ['Test order. No money is moving.', 'Back to the piece', 'Step 1 of 3: your details.', 'Size 12, inner diameter 16.5 mm', '₹2,46,099 including GST', 'Price for 26 December 2026, at that day’s gold rate.', `Hallmark: HUID FP${`${n}`.padStart(4, '0')}. You can check it in the BIS Care app.`, 'Certificate: IGI 700000001', 'If you pay today, the piece is with you by 9 January 2027 at the latest.', 'You pay by net banking or with a card',
      'Every field is needed, unless it says optional.', 'As on your PAN card.', 'We and the courier call this number about the delivery.', 'India time. We call or write before the piece leaves.', 'By insured courier, to an address in India', 'Kochi, A street, Kochi', 'The bill goes into a closed envelope with your name on it.', 'Please tell them that you gave us their name and number.', 'Anything the courier should know? (optional)',
      'The law asks for your PAN when an order comes to more than ₹2,00,000. This also holds for orders that belong together. We check it on the tax department’s page and print it on your bill. We never write it in an e-mail. If you would rather not type it here, call us: Kochi +91 98000 00001, Calicut +91 98000 00002. If you live abroad and have a PAN, please give it. If you have none, call us before you order.',
      'You can cancel without charge until we pack the piece.', 'I have read these terms and agree to them.', 'Test House LLP, A street, Kochi 682001 needs your name, telephone, e-mail and address to make, bill and deliver your piece, your PAN and date of birth, which we type into the page of the Income Tax Department to check them, and the name and number of the person who receives it. The courier gets the name, address and number for the delivery.', 'The bill, with your PAN, travels in the parcel.', 'the PAN is deleted here 30 days after delivery and stays only on the bill. You can ask to see, correct or delete your data: Test Officer, help@test.invalid.',
      'When you press Continue, we hold the piece for you for 30 minutes while you pay. You can ask for more time.', 'Nothing is charged yet. You see everything once more before you pay.', 'Would you rather talk to us?']) expect(p.text).toContain(said)
    expect(p.text).not.toMatch(/Size and wishes|made for me|is stored/)
    // Opened just now, for a new address, at the price and with the terms that are shown.
    expect(p.seal).toEqual({ mode: 'test', piece: id, token: null, from: null, paise: 24609900, at: NOW.getTime(), terms: `sign of: ${TERMS.ready}` })
  })
  it('asks for no PAN below the limit, and says so nowhere', async () => {
    const p = await page((await aRing({ diamondValue: 20000 })).slug)
    expect([p.asks, /PAN|tax department|Income Tax/.test(p.text!), /or by UPI/.test(p.text!)]).toEqual([[...COURIER, 'agree'], false, true])
  })
  it('for a piece that is made to order it asks for the size, and for a second tick', async () => {
    const p = await page((await aRing({ availability: 'made-to-order', promiseDays: 28, liesAt: null, huid: null })).slug)
    expect(p).toMatchObject({ asks: [...COURIER.filter((x) => x !== 'wishes'), 'wishes', ...PAN, 'agree', 'agreeMade'], ticked: [], loose: [] })
    for (const said of ['Size and wishes', 'This piece is made for me. I can cancel it until you write to me that work has begun.', 'When you press Continue, the price stands for 30 minutes while you pay. You can ask for more time.', 'with you by 23 January 2027 at the latest', 'You can cancel it without charge until we write to you that work has begun']) expect(p.text).toContain(said)
    expect(p.text).not.toMatch(/Hallmark: HUID|courier should know|we hold the piece|hold the piece\./)
  })
  it('says nothing of a courier while there is none, and why where a piece is worth too much for him', async () => {
    await setUp(COLLECT)
    const p = await page((await aRing()).slug)
    expect(p.asks).toEqual(['name', 'email', 'phone', 'reach', 'boutique', 'otherCollects', 'ownAddress', 'state', ...PAN, 'agree'])
    for (const said of ['You collect this piece at a boutique.', 'We call this number about your piece.', 'The State where you live. It decides how the GST is split. If you live abroad and want to collect the piece yourself, please call us before you order.', 'ready for you at Kochi or Calicut by 9 January 2027 at the latest', 'You can cancel without charge until you have collected it.']) expect(p.text).toContain(said)
    expect([/courier|parcel|deliver your piece, and the name/i.test(p.text!), p.html.includes('type="hidden" name="delivery" value="collect"'), p.loose]).toEqual([false, true, []])
    await setUp({ courierName: 'Test Courier', courierContract: 'C 1', courierInsurer: 'Test Insurer', courierLimit: 200000 })
    expect((await page((await aRing()).slug)).text).toContain('You collect this piece at a boutique. At this value we do not send a piece by courier.')
    await setUp({ courierLimit: 1000000 })
  })
})

describe('when the piece cannot be bought', () => {
  const refused = async (x: Partial<Piece>, order?: Partial<Order>) => { const { id, slug } = await aRing(x); if (order) await row(id, order); const p = await page(slug); return { h1: p.h1, says: p.says, form: p.form, buttons: p.buttons, held: /whether we can hold the piece/.test(p.text!), piece: [`data-piece-id="${id}"`, 'data-piece-name="Lotus ring"', 'data-ask="Hello. I would like to ask about Lotus ring: '].every((a) => p.html.includes(a)) } }
  const says = (sentence: string) => ({ h1: ['Lotus ring'], says: [sentence], form: false, buttons: ['Enquire about this piece'], held: false, piece: true })
  it('the page says why, in one sentence, and offers to ask', async () => {
    expect(await refused({ sellingMode: 'enquire' })).toEqual(says('This piece is sold by enquiry. Please ask us.'))
    expect(await refused({}, { state: 'paid' })).toEqual(says('This piece has been sold. Ask us for one like it.'))
    expect(await refused({}, { state: 'awaiting', payBy: later(10), holdUntil: later(25) })).toEqual(says('Someone else is buying this piece at the moment. It may become free again at 12:25. If you are that buyer, the link to your order is in your e-mail.'))
    expect(await refused({}, { state: 'held', holdUntil: days(2) })).toEqual(says('This piece is held for a client until 12:00 on 28 December. Please ask us.'))
    expect(await refused({}, { state: 'held', holdUntil: later(-5) })).toEqual(says('This piece is held at the moment. Please ask us.'))
    expect(await refused({ labour: 700000 })).toEqual(says('At this price we take payment at a boutique or by bank transfer. Ask us whether we can hold it for you. Until we have answered, anybody can buy it.'))
    expect(await refused({ price: 90000, huid: null })).toEqual(says('This piece cannot be bought online yet. Please ask us.'))
  })
  it('also while the shop is closed, and while the gold rate is not confirmed', async () => {
    const { slug } = await aRing(), rate = (x: object) => payload.updateGlobal({ slug: 'gold-rate', data: x as never, context: { internal: true } })
    await rate({ heldRate22: 12600, heldRate18: 10300, heldRate24: 13700, heldDate: NOW.toISOString() })
    expect((await page(slug)).says).toEqual(['We are confirming today’s gold rate. Please ask us for today’s price.'])
    await rate({ heldRate22: null, heldRate18: null, heldRate24: null, heldDate: null })
    await setUp({ on: false })
    expect((await page(slug)).says).toEqual(['Online buying is closed at the moment. Please ask us about this piece.'])
    await setUp({ on: true })
    expect((await page(slug)).form).toBe(true)
  })
  it('a piece that was taken off the site is named, without its photograph. One that was never on it is not there', async () => {
    const { id, slug } = await aRing()
    await payload.update({ collection: 'pieces', id, data: { _status: 'draft' } })
    const p = await page(slug)
    expect([p.h1, p.says, p.form, p.html.includes('class="media"')]).toEqual([['Lotus ring'], ['This piece is no longer on the site. Please ask us.'], false, false])
    const { slug: draft } = await aRing({ _status: 'draft' } as Partial<Piece>)
    for (const at of [draft, 'nothing-here']) expect((await page(at)).to).toMatch(/404/)
  })
})

describe('with the address of an earlier order', () => {
  const FULL = { buyerName: 'Anitha Test', reach: 'After six', delivery: 'courier', recipientName: 'Deepa', recipientPhone: '98000 00010', ownAddress: 'Somewhere abroad', addressLine: '12 Rose Street', locality: 'Town side', landmark: 'By the river', pin: '682001', town: 'Kochi', stateCode: '32', wishes: 'Ring twice', panTail: '234F', panName: 'A TEST' } as const
  const TOLD = { name: 'Anitha Test', email: 'buyer@test.invalid', phone: '+91 98000 00009', reach: 'After six', delivery: 'courier', who: 'other', recipientName: 'Deepa', recipientPhone: '98000 00010', ownAddress: 'Somewhere abroad', addressLine: '12 Rose Street', locality: 'Town side', landmark: 'By the river', pin: '682001', town: 'Kochi', state: '32' }
  it('one that waits is changed: its price and its address stay, also while the shop is closed or the piece is off the site', async () => {
    const { id, slug } = await aRing(), o = await row(id, FULL)
    const p = await page(slug, o.token!)
    expect(p).toMatchObject({ values: { ...TOLD, wishes: 'Ring twice' }, ticked: [], loose: [], seal: { token: o.token, from: null, paise: 24610000, at: NOW.getTime() - 3000 } })
    expect([p.text!.includes('PAN ending 234F is stored. Leave these fields empty to keep it.'), p.text!.includes('₹2,46,100 including GST'), /When you press Continue|A TEST/.test(p.html)]).toEqual([true, true, false])
    await setUp({ on: false }); expect((await page(slug, o.token!)).form).toBe(true); await setUp({ on: true })
    // A ready piece stays on the site while an order waits for it. One that is made to order can go, and its order goes on.
    const made = await aRing({ availability: 'made-to-order', promiseDays: 28, liesAt: null, huid: null }), waits = await row(made.id, { ...FULL, madeToOrder: true, holdsPiece: null })
    await payload.update({ collection: 'pieces', id: made.id, data: { _status: 'draft' } })
    expect(await page(made.slug, waits.token!)).toMatchObject({ form: true, h1: ['Order Lotus ring'], seal: { token: waits.token, piece: made.id } })
    expect(await page(made.slug)).toMatchObject({ form: false, says: ['This piece is no longer on the site. Please ask us.'] })
  })
  it('one that goes on elsewhere leads there', async () => {
    for (const x of [{ attempt: 'pending' }, { attempt: 'unknown' }, { paymentId: 'pay_x' }, { payBy: later(-1) }, { state: 'paid' }, { state: 'delivered' }, { state: 'returned', holdsPiece: null }, { state: 'cancelled', holdsPiece: null, number: 'TEST2627-9001', paymentId: 'pay_y' }] as Partial<Order>[]) {
      const { id, slug } = await aRing(), o = await row(id, x)
      expect((await page(slug, o.token!)).to, JSON.stringify(x)).toBe(`/order/${o.token}`)
    }
    // A client's hold that he is ordering from already leads to that order.
    const { id, slug } = await aRing(), hold = await row(id, { state: 'released' }), o = await row(id, { cameFrom: hold.id })
    expect((await page(slug, hold.token!)).to).toBe(`/order/${o.token}`)
  })
  it('one that has run out begins again as a new one, and a client’s hold is in nobody’s way who comes from it', async () => {
    const a = await aRing(), over = await row(a.id, { ...FULL, state: 'expired' })
    expect(await page(a.slug, over.token!)).toMatchObject({ form: true, values: { ...TOLD, wishes: 'Ring twice' }, seal: { token: null, from: over.token, paise: 24609900, at: NOW.getTime() - 3000 } })
    const b = await aRing({ labour: 700000 }), hold = await row(b.id, { state: 'held', holdUntil: days(2), panProof: 'form97' })
    expect((await page(b.slug)).form).toBe(false)
    const p = await page(b.slug, hold.token!)
    // Above the limit he pays by transfer, and whoever has shown his papers at the boutique is not asked for a PAN.
    expect([p.form, p.asks!.includes('pan'), p.seal, p.text!.includes('we hold the piece for you until the end of Monday, 28 December, for your bank transfer.')]).toEqual([true, false, expect.objectContaining({ from: hold.token, token: null }), true])
    // An order that came from the hold and ran out has given the piece back to it.
    const again = await row(b.id, { state: 'expired', cameFrom: hold.id })
    expect((await page(b.slug, again.token!)).form).toBe(true)
    // The time of the hold is over: first somebody looks whether the piece is still there.
    const c = await aRing(), late = await row(c.id, { state: 'held', holdUntil: later(-5) })
    expect((await page(c.slug, late.token!)).says).toEqual(['This piece is held at the moment. Please ask us.'])
  })
  it('one for another piece fills in the fields and nothing else. A paid one keeps to itself what its own page does not show', async () => {
    const { slug } = await aRing(), other = await row((await aRing()).id, { ...FULL, state: 'expired' }), paid = await row((await aRing()).id, { ...FULL, state: 'paid' })
    expect(await page(slug, other.token!)).toMatchObject({ values: TOLD, seal: { token: null, from: null, paise: 24609900 } })
    const p = await page(slug, paid.token!)
    expect(p.values).toEqual({ name: 'Anitha Test', delivery: 'courier', who: 'other', recipientName: 'Deepa', pin: '682001', town: 'Kochi', state: '32' })
    expect(p.html).not.toMatch(/Rose Street|buyer@test|00009|00010|Somewhere abroad|234F/)
  })
  it('one of another kind, or anything else that somebody writes there, counts for nothing', async () => {
    const { id, slug } = await aRing(), real = await row(id, { ...FULL, mode: 'live', state: 'expired' })
    for (const from of [real.token!, 'f'.repeat(40), "' or 1=1", '']) expect(await page(slug, from)).toMatchObject({ form: true, values: {}, seal: { from: null, at: NOW.getTime() } })
  })
})

describe('the answer to the form', () => {
  const answered = async (x: Partial<FormState>, props: object = {}) => {
    const { BuyForm } = await import('@/components/shop/BuyForm')
    const first = { values: {}, errors: {}, form: null, quote: { price: { total: 24610000, lines: [], taxable: 1, gst: 1, gstPercent: 3, fixed: true, gold: null }, needsPan: true, why: null, gaps: [], until: null, ways: ['courier', 'collect'], byTransfer: false }, seal: 'v1.x', n: 1, ...x }
    const said = { pan: 'PAN.', terms: 'Terms.', press: null, notice: { seller: 'S', panDays: 30, officer: null, privacy: null }, stored: null, tooDear: false }
    const html = await draw(createElement(BuyForm, { action: async (s: FormState) => s, first, made: true, asksPan: true, boutiques: [{ id: 1, name: 'Kochi' }, { id: 2, name: 'Calicut' }], said, head: null, piece: null, applies: null, refusal: null, ...props } as never))
    return { html, box: html.slice(html.indexOf('id="now"'), html.indexOf('</section>')).split('<section')[0], loose: loose(html) }
  }
  const ALL = ['name', 'email', 'phone', 'reach', 'delivery', 'boutique', 'otherCollects', 'recipientName', 'recipientPhone', 'ownAddress', 'addressLine', 'locality', 'landmark', 'pin', 'town', 'state', 'wishes', 'pan', 'panName', 'bornMonth', 'agree', 'agreeMade']
  it('names every field that is wrong, leads to it, and says it once more at the field', async () => {
    const a = await answered({ errors: Object.fromEntries(ALL.map((f) => [f, `Wrong: ${f}.`])) })
    expect([a.loose, words(a.box)]).toEqual([[], expect.stringContaining('Please look at these 22 fields again Wrong: name. Wrong: email.')])
    for (const f of ALL) {
      const at = f === 'bornMonth' ? 'born' : f
      expect(a.box, f).toContain(`href="#f-${at}"`)
      expect(a.html, f).toContain(`id="f-${at}-error"`)
      expect(a.html, f).toMatch(new RegExp(`aria-describedby="[^"]*f-${at}-error`))
    }
    expect(words((await answered({ errors: { pin: 'Wrong.' } })).box)).toContain('Please look at this field again Wrong.')
  })
  it('keeps everything that was typed, also what was ticked', async () => {
    const values = { name: 'A "B"', email: 'a@b.test', delivery: 'courier', who: 'other', boutique: '2', state: '32', pan: 'ABCPE1234F', panOther: 'on', bornDay: '1', agree: 'on', wishes: 'Two\nlines', sure: 's' }, { html } = await answered({ values, errors: { pin: 'Wrong.' } })
    for (const [name, value] of Object.entries(values)) {
      const tag = name === 'state' ? html.match(/<option value="32"[^>]*>/)![0] : name === 'wishes' ? html.match(/<textarea[^>]*name="wishes"[^>]*>[^<]*/)![0] : [...html.matchAll(new RegExp(`<input[^>]*name="${name}"[^>]*>`, 'g'))].map((m) => m[0]).find((t) => !/type="radio"/.test(t) || t.includes(`value="${value}"`))!
      expect(tag, name).toMatch(value === 'on' || ['delivery', 'who', 'boutique'].includes(name) ? /checked/ : name === 'state' ? /selected/ : name === 'wishes' ? /Two\nlines/ : new RegExp(value.replace(/"/g, '&quot;')))
    }
  })
  it('stands above the form, which stays, also when the piece cannot be bought any more', async () => {
    const refusal = createElement('p', null, 'Refused.')
    expect((await answered({ n: 0 }, { refusal })).html).toBe('<p>Refused.</p>')
    const a = await answered({ form: 'Someone else is buying this piece at the moment.' }, { refusal })
    expect([words(a.box), a.html.includes('<form'), a.html.includes('Refused')]).toEqual([expect.stringContaining('Someone else is buying this piece at the moment.'), true, false])
  })
  it('leads to the order, or comes back with what was typed', async () => {
    const place = await import('@/lib/orders/place'), { sendOrder } = await import('@/app/(frontend)/buy/[slug]/action'), form = new FormData()
    form.set('name', 'Anitha')
    const sent = vi.spyOn(place, 'placeOrder').mockResolvedValueOnce({ go: '/order/abc' })
    await expect(sendOrder('x', {} as FormState, form)).rejects.toMatchObject({ digest: expect.stringContaining('/order/abc') })
    expect(sent.mock.calls[0][1]).toMatchObject({ slug: 'x', form })
    sent.mockRestore()
    expect((await sendOrder('x', {} as FormState, form)).values).toEqual({ name: 'Anitha' })
    // The State stands on the page once it is chosen how the piece is received. Nobody is led to a field that he cannot see.
    const wrong = async (errors: Record<string, string>) => { vi.spyOn(place, 'placeOrder').mockResolvedValueOnce({ state: { values: {}, errors, form: null, quote: null, seal: null, n: 1 } }); return Object.keys((await sendOrder('x', {} as FormState, form)).errors) }
    expect([await wrong({ name: 'a', delivery: 'b', state: 'c', agree: 'd' }), await wrong({ state: 'c', agree: 'd' })]).toEqual([['name', 'delivery', 'agree'], ['state', 'agree']])
  })
  it('is not made anew when the site itself has failed: without the database there would be no page, and what was typed would be gone', async () => {
    const { sendOrder } = await import('@/app/(frontend)/buy/[slug]/action'), form = new FormData()
    form.set('name', 'Anitha')
    madeNew.mockClear()
    const gone = vi.spyOn(payload, 'find').mockRejectedValue(new Error('Connection terminated')), quiet = vi.spyOn(payload.logger, 'error').mockImplementation(() => {})
    const lost = await sendOrder('x', {} as FormState, form)
    gone.mockRestore(); quiet.mockRestore()
    expect([lost.form, lost.values, madeNew.mock.calls.length]).toEqual([expect.stringMatching(/^Something went wrong on our side/), { name: 'Anitha' }, 0])
    // Any other answer makes it anew: the price, the terms and the ways may have changed.
    await sendOrder('x', {} as FormState, form)
    expect(madeNew).toHaveBeenCalledTimes(1)
  })
})
