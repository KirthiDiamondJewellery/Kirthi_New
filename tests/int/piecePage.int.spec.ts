import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order, Piece, Selling } from '@/lib/orders/contract'
import config from '@/payload.config'
import { aHouse, dataOf, draw, each, TRIAL, words } from '../draw'
import { aPiece, COLLECT, days, later, NOW, orderFor } from '../shop'

/** The page of a piece in every state of 13.2: what somebody reads, which buttons there are, and what search engines are told, which has to be the same (16.2). */
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
let payload: Payload, house: Awaited<ReturnType<typeof aHouse>>, n = 0
const setUp = (data: Partial<Selling>) => payload.updateGlobal({ slug: 'selling', data: data as never, context: { internal: true } })
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  payload = await getPayload({ config: await config }); house = await aHouse(payload)
}, 120_000)
beforeEach(() => { for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v) })
afterAll(async () => { vi.useRealTimers(); vi.unstubAllEnvs(); await payload.db.destroy?.() })

/** A piece on the site, and what its page then holds. The order for it, if there is one, is that of a trial. */
async function page(x: Partial<Piece> = {}, order?: Partial<Order>) {
  const { id: _, slug: __, ...ring } = aPiece({ liesAt: house.kochi, huid: `HU${`${++n}`.padStart(4, '0')}`, ...x }), slug = `piece-${n}`, id = await house.make('pieces', { ...ring, slug })
  if (order) await house.make('orders', orderFor(id, { mode: 'test', ...order }))
  const { default: Page } = await import('@/app/(frontend)/shop/[slug]/page'), html = await draw(await Page({ params: Promise.resolve({ slug }) }))
  const info = html.slice(html.indexOf('piece-info'), html.indexOf('</section>', html.indexOf('piece-info'))), product = dataOf(html, 'Product')
  return {
    html, info: words(info), price: words(info.match(/<p class="price".*?<\/p>/)?.[0] ?? ''), says: each(info, 'p', 'class="says"')[0] ?? null, applies: each(info, 'p', 'class="applies"'),
    parts: [...info.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((m) => words(m[1])), buttons: each(info, 'a', 'btn').filter((b) => !/WhatsApp/.test(b)), main: each(info, 'a', 'btn primary'), offer: product ? `${product.offers.price} ${product.offers.availability?.split('/').pop() ?? 'nothing said'}` : null,
    bench: Object.fromEntries([...html.matchAll(/<dt class="mono">(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((m) => [m[1], words(m[2])])),
  }
}
const BUY = ['Buy this piece', 'Enquire about this piece'], ASK = ['Enquire about this piece']
/** Words that belong to buying. None of them stands on the page of a piece that cannot be bought there. */
const OF_BUYING = /Buy this|Delivered|Ready to collect|Insured delivery|Collected|You pay|You buy from|cancel|law asks|time to think|to buy\b/

describe('a piece that can be bought', () => {
  it('has its price in parts, what applies, and one main button', async () => {
    const p = await page()
    expect(p).toMatchObject({ price: '₹2,46,099 including GST', says: null, buttons: BUY, main: ['Buy this piece'], offer: '246099 InStock' })
    expect(p.parts).toEqual(['Gold, 4.2 g of 18 carat (750) ₹37,821', 'Diamonds ₹1,80,000', 'Labour ₹21,110', 'GST at 3% ₹7,168', 'Insured delivery included', 'Total ₹2,46,099'])
    expect(p.applies).toEqual([
      'Delivered within 14 days of payment, by insured courier and against signature, or collected at a boutique.',
      'Size 12, inner diameter 16.5 mm. It comes in this size. If it does not fit, you can return it within 7 days. Ask us before you order whether its size can be changed.',
      'The law asks for your PAN when an order comes to more than ₹2,00,000. This also holds for orders that belong together.',
      'Would you like time to think? Ask us whether we can hold it for you. Until we have answered, anybody can buy it.',
    ])
    for (const said of ['Price for 26 December 2026, at that day’s gold rate. It changes as the rate changes.', 'You pay by net banking or with a card of a bank in India. A card issued abroad', 'You buy from Test House LLP, with boutiques in Kochi and Calicut.', 'Kochi: +91 98000 00001', 'Calicut: +91 98000 00002']) expect(p.info).toContain(said)
    expect(words(p.html)).toContain('You can cancel without charge until we pack the piece.')
    expect(p.html).toContain('rel="nofollow" href="/buy/')
  })
  it('says of the labour how it is reckoned, where that is for each gram or in per cent of the gold', async () => {
    const labour = async (labour: number, labourBy: Piece['labourBy']) => { const p = await page({ labour, labourBy }); return [p.parts[2], p.price, p.offer] }
    expect([await labour(14, 'percent'), await labour(850, 'gram')]).toEqual([['Labour, 14% of the gold ₹5,295', '₹2,29,809 including GST', '229809 InStock'], ['Labour, ₹850 a gram ₹3,570', '₹2,28,033 including GST', '228033 InStock']])
  })
  it('names UPI, and no PAN, below the limits of both', async () => {
    const p = await page({ diamondValue: 20000 })
    expect([/law asks/.test(p.info), /, or by UPI\. A card issued abroad/.test(p.info), p.price]).toEqual([false, true, '₹81,299 including GST'])
  })
  it('at a fixed price it shows what of it is GST, and names no gold rate', async () => {
    const p = await page({ price: 150000, priceNote: 'with its chain' })
    expect([p.price, p.parts, /gold rate/.test(p.info)]).toEqual(['₹1,50,000 including GST, with its chain', ['Price before GST ₹1,45,631', 'GST at 3% ₹4,369', 'Insured delivery included', 'Total ₹1,50,000'], false])
  })
  it('made to order: its own days and terms, hallmarked before delivery, and no word for its data', async () => {
    const p = await page({ availability: 'made-to-order', promiseDays: 28, liesAt: null, huid: null, leadTime: 'Six weeks' })
    expect(p.applies[0]).toBe('Made to order. Delivered within 28 days of payment, by insured courier and against signature, or collected at a boutique. It will be hallmarked before delivery.')
    expect([p.buttons, p.offer, p.applies.length, p.bench.Hallmark, p.bench.Availability, p.bench['Lead time']]).toEqual([BUY, '246099 nothing said', 3, 'Will be hallmarked before delivery', 'Made to order', undefined])
    expect(words(p.html)).toContain('This piece is made for you. You can cancel it without charge until we write to you that work has begun')
    // A piece without gold gets no hallmark, and nobody promises one.
    const plain = await page({ availability: 'made-to-order', promiseDays: 28, liesAt: null, huid: null, goldPurity: 'none', goldWeight: null })
    expect([/hallmarked/i.test(plain.html), plain.buttons]).toEqual([false, BUY])
  })
  it('its report comes with it, and nobody can copy its number for the hallmark', async () => {
    const p = await page({ huid: 'SECRET', certificateLab: 'IGI', certificateNumber: '123' })
    expect([p.bench.Hallmark, p.html.includes('SECRET'), words(p.html).includes('The grading report belongs to this piece and comes with it. Ask us if you would like to see it before you buy.')]).toEqual(['Hallmarked, with HUID', false, true])
  })
  it('while pieces can only be collected, nothing is said of a courier', async () => {
    await setUp(COLLECT)
    const ready = await page(), made = await page({ availability: 'made-to-order', promiseDays: 28, liesAt: null, huid: null })
    await setUp({ courierName: 'Test Courier', courierContract: 'C 1', courierLimit: 1000000, courierInsurer: 'Test Insurer' })
    expect([ready.applies[0], ready.parts[4], made.applies[0]]).toEqual(['Ready to collect at Kochi or Calicut within 14 days of payment.', 'Collected at a boutique', 'Made to order. Ready to collect at Kochi or Calicut within 28 days of payment. It will be hallmarked before delivery.'])
    expect([ready, made].map((p) => /courier|insured|parcel/i.test(p.info))).toEqual([false, false])
  })
})

describe('a piece that cannot be bought just now', () => {
  it.each<[what: string, order: Partial<Order>, says: string]>([
    ['by a buyer who has not paid yet', { state: 'awaiting', payBy: later(20), holdUntil: later(35) }, 'This piece is held for a buyer until 12:35 on 26 December. It may become free again then. If you are that buyer, the link to your order is in your e-mail.'],
    ['for a client of the house', { state: 'held', holdUntil: days(2) }, 'This piece is held for a client until 12:00 on 28 December.'],
    ['while a bank is silent, after the time has ended', { state: 'awaiting', attempt: 'pending', payBy: later(-40), holdUntil: later(-25) }, 'This piece is held at the moment. Please ask us.'],
  ])('is held %s', async (_, order, says) => {
    const p = await page({}, order)
    expect(p).toMatchObject({ price: '₹2,46,099 including GST', says, applies: [], buttons: ASK, main: ASK, offer: '246099 OutOfStock' })
    expect([p.bench.Availability, /You pay|time to think|You buy from/.test(p.info)]).toEqual(['Held', false])
  })
  it('sold: no price, and nothing for search engines', async () => {
    const p = await page({}, { state: 'paid' })
    expect(p).toMatchObject({ price: '', says: null, parts: [], applies: [], buttons: ['Ask for one like it'], offer: null })
    expect([p.info.includes('Ref'), p.info.includes('Ring, sold'), p.bench.Availability]).toEqual([false, false, 'Sold'])
  })
  it('above the largest amount that is paid online', async () => {
    const dear = { labour: 500000 }, both = await page(dear); await setUp({ bankDetails: null })
    const one = await page(dear); await setUp({ bankDetails: 'Test Bank, account 1' })
    expect(both).toMatchObject({ price: '₹7,39,356 including GST', says: 'At this price we take payment at a boutique or by bank transfer. Ask us whether we can hold it for you. Until we have answered, anybody can buy it.', buttons: ASK, offer: '739356 InStoreOnly', applies: [] })
    expect([one.says?.split('.')[0], OF_BUYING.test(both.info.replace(both.says!, ''))]).toEqual(['At this price we take payment at a boutique', false])
  })
  it('while a new gold rate waits for somebody to confirm it, and once the last one is too old', async () => {
    const rate = (data: object) => payload.updateGlobal({ slug: 'gold-rate', data: data as never, context: { internal: true } })
    await rate({ heldRate22: 12500, heldDate: NOW.toISOString() }); const today = await page()
    await rate({ heldDate: days(-1) }); const before = await page()
    await rate({ heldRate22: null, heldDate: null, rateDate: days(-9) }); const old = await page()
    await rate({ rateDate: NOW.toISOString() })
    expect([today.price, today.says, today.buttons, today.offer]).toEqual(['₹2,46,099 including GST', 'The gold rate has moved today. We confirm the new price before anyone buys.', ASK, null])
    expect(before.says).toBe('The gold rate has moved. We confirm the new price before anyone buys.')
    expect([old.price, old.says, old.buttons, old.offer]).toEqual(['Price on request', null, ASK, null])
  })
  it('by enquiry only, incomplete, or while the shop is closed: its price as before, and nothing about buying', async () => {
    const own = { leadTime: 'Six weeks' }, enquiry = await page({ ...own, sellingMode: 'enquire' }), incomplete = await page({ ...own, liesAt: null })
    vi.unstubAllEnvs()
    const closed = await page(own)
    for (const p of [enquiry, incomplete, closed]) {
      expect(p).toMatchObject({ price: '₹2,46,099 including GST', says: null, applies: [], buttons: ASK, main: ASK, offer: '246099 InStoreOnly' })
      expect([p.parts.length, p.bench['Lead time'], OF_BUYING.test(p.info)]).toEqual([5, 'Six weeks', false])
    }
  })
  it('and a client’s hold says so also while the shop is closed', async () => {
    vi.unstubAllEnvs()
    const p = await page({}, { mode: 'live', state: 'held', holdUntil: days(2) })
    expect([p.says, p.offer, p.parts.length]).toEqual(['This piece is held for a client until 12:00 on 28 December.', '246099 OutOfStock', 5])
  })
})

it('a tile says of a sold piece that it is sold, and of a held one nothing', async () => {
  const { PieceTile } = await import('@/components/Blocks')
  const tile = async (order?: Partial<Order>) => { await page({ reference: 'R 1' }, order); return words(await draw(await PieceTile({ piece: (await payload.find({ collection: 'pieces', where: { slug: { equals: `piece-${n}` } } })).docs[0] }))) }
  expect([await tile(), await tile({ state: 'awaiting' }), await tile({ state: 'paid' }), await tile({ state: 'sold' })]).toEqual(['Lotus ring Ref. R 1, available', 'Lotus ring Ref. R 1, available', 'Lotus ring Ref. R 1, sold', 'Lotus ring Ref. R 1, sold'])
})
