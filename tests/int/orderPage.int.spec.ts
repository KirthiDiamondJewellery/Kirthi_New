import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order, OrderEvent, Piece, Said, Selling } from '@/lib/orders/contract'
import { lockKey } from '@/lib/orders/rules'
import config from '@/payload.config'
import { aHouse, draw, each, loose, TRIAL, words } from '../draw'
import { aPiece, days, later, NOW, orderFor } from '../shop'

/** The page of an order in every state (13.6 and 13.7): what it says, what can be pressed, and what it never shows once it is paid. */
const now = vi.hoisted(() => ({ agent: 'a browser', answer: null as null | ((...x: unknown[]) => unknown), asked: [] as unknown[][] }))
vi.mock('next/cache', () => ({ revalidatePath: () => {}, refresh: () => {} }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers({ 'user-agent': now.agent }) }))
vi.mock('@/components/shop/OrderWatch', () => ({ OrderWatch: () => 'It looks by itself.' }))
vi.mock('@/lib/orders/steps', () => ({ step: async (_: unknown, ...x: unknown[]) => { now.asked.push(x); return now.answer?.(...x) ?? { ok: false, code: 'not-now' } } }))
let payload: Payload, house: Awaited<ReturnType<typeof aHouse>>, user: number, n = 0
const setUp = (data: Partial<Selling>) => payload.updateGlobal({ slug: 'selling', data: data as never, context: { internal: true } })
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  payload = await getPayload({ config: await config }); house = await aHouse(payload)
  user = (await payload.create({ collection: 'users', data: { email: 'deepa@test.invalid', password: 'a-long-phrase-A1', role: 'editor', name: 'Deepa' } as never })).id as number
}, 120_000)
beforeEach(() => { for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v); now.answer = null; now.asked.length = 0; now.agent = 'a browser' })
afterAll(async () => { vi.useRealTimers(); vi.unstubAllEnvs(); await payload.db.destroy?.() })

type Row = Partial<Order>
/** What only the buyer and the house know. None of it may stand anywhere in a page once an order is no longer waiting, not even hidden. */
const SECRET = { buyerEmail: 'anitha.long@test.invalid', buyerPhone: '+91 98765 43210', addressLine: '12 Rose Street', landmark: 'By the river', ownAddress: '7 Long Road, Dubai', recipientPhone: '98765 00010', wishes: 'Ring twice', panTail: '234F', panName: 'ANITHA T', reach: 'After six' }
const COURIER: Row = { buyerName: 'Anitha Test', delivery: 'courier', locality: 'Town side', pin: '682001', town: 'Kochi', stateCode: '32', needsPan: true, terms: { text: 'The price includes GST.', changed: days(-20), agreedAt: later(-20) }, ...SECRET, ownAddress: null, recipientPhone: null }
const collect = (): Row => ({ ...COURIER, delivery: 'collect', collectAt: house.kochi, otherCollects: 'Deepa', addressLine: null, locality: null, landmark: null, pin: null, town: null, ownAddress: SECRET.ownAddress })
const OTHER: Row = { recipientName: 'Meera', recipientPhone: SECRET.recipientPhone, ownAddress: SECRET.ownAddress }
const MADE = { madeToOrder: true, holdsPiece: null } as Row, SUM = 24610000
const taken = (): Row => ({ handler: user, handlerAt: house.kochi })
const event = (order: number, kind: string, what: string, x: Partial<OrderEvent> = {}) => payload.create({ collection: 'order-events', data: { order, kind, what, at: NOW.toISOString(), byWhom: 'Site', ...x } as never })
/** An order for a piece of its own, or for this one. */
async function order(x: Row, events: [string, string, Partial<OrderEvent>?][] = [], on?: number) {
  const { id: _, slug: __, ...ring } = aPiece({ liesAt: house.kochi, huid: x.madeToOrder ? null : `OP${`${++n}`.padStart(4, '0')}`, ...(x.madeToOrder ? { availability: 'made-to-order', promiseDays: 28, liesAt: null } : {}) } as Partial<Piece>)
  const piece = on ?? ((await house.make('pieces', { ...ring, slug: `order-${++n}` })) as number), { pieceCopyOf } = await import('@/lib/orders/quote')
  const doc = (await payload.findByID({ collection: 'pieces', id: piece, depth: 0 })) as Piece, copy = pieceCopyOf(doc, { s: { deliveryDays: 14 } as Selling })
  const price = { total: SUM, lines: [{ label: 'Gold, 4.2 g of 18 carat (750)', paise: 3782100 }, { label: 'Labour', paise: 20111100 }], taxable: 23893200, gst: 716800, gstPercent: 3, fixed: false, gold: { weight: 4.2, purity: '18 carat (750)', perGram: 900500, rateDate: '2026-12-26T00:00:00.000Z', readAt: NOW.toISOString(), source: null } }
  const { number, ...o } = orderFor(piece, { mode: 'test', ...COURIER, huid: doc.huid, pieceCopy: copy, priceCopy: price, linkUrl: 'https://rzp.io/i/made-up', ...x })
  const row = (await payload.create({ collection: 'orders', data: { ...o, number: 'number' in x ? x.number : number } as never, showHiddenFields: true })) as Order
  for (const [kind, what, more] of events) await event(row.id, kind, what, more)
  return { ...row, piece }
}
async function page(o: { token?: string | null }, said?: string) {
  const it = await import('@/app/(frontend)/order/[token]/page'), props = { params: Promise.resolve({ token: o.token! }), searchParams: Promise.resolve({ said }) }
  const html = await draw(await it.default(props)), title = ((await it.generateMetadata(props)).title as { absolute: string }).absolute
  const text = words(html), says = html.slice(html.indexOf('id="now"'), html.indexOf('</div>', html.indexOf('id="now"')))
  // Everything that can be pressed, in its order: buttons with the step they ask for, and the links that look like one.
  const does = [...html.matchAll(/<a class="btn[^"]*"[^>]*>([\s\S]*?)<\/a>|<button[^>]*value="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => (m[2] ? `${m[2]}: ${words(m[3])}` : words(m[1])))
  return { html, text, title, h1: each(html, 'h1')[0], says: words(says.replace(/^[^>]*>/, '')), does, blocks: each(html, 'summary'), links: Object.fromEntries([...html.matchAll(/<a [^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [words(m[2]), m[1].replace(/&amp;/g, '&')])), loose: loose(html) }
}

const BANK = 'With UPI and cards the bank returns the money within 5 days, and after that owes you ₹100 for each day. With net banking it can take longer; please ask your bank.'
const REFUND = 'The full amount goes back to the account or card you paid from. We start the refund by 28 December. Your bank then needs up to 10 working days to show it.'
const REFUND_BY = { refundDue: SUM, refundBy: days(2) }, NOT_YET = ' We have not started the refund yet. The date will appear here.'
const RUN_OUT = 'If your bank has taken the money after all, your order becomes valid again as long as the piece is free, and we write to you at once. If it is not free, the full amount goes back to you.'
const MIND = 'If you change your mind, tell us by 1 January. Trying it on is fine; it must not have been worn beyond that. We collect it at an address in India, insured, at our cost, and refund what you paid.'
const FAULT = 'If it is faulty or not as described, tell us, also later. You choose: we repair it, replace it if we can, or take it back and refund you in full. It costs you nothing.'
const PARCEL = 'Please have a photo identity card ready. Only the courier at your door asks for the code of the parcel. Refuse the parcel if the seal is broken, and film the opening. It helps us both if something is wrong; your rights do not depend on it.'
const RECEIPT = 'The receipt goes to an…@test.invalid. If it is not there in ten minutes, look among unwanted mail, or call us.'
const LINK = ' If you are that buyer, the link to your order is in your e-mail.'
const PAY = 'Pay ₹2,46,100', MORE = 'more-time: I need more time', LOOK = 'look: Look again', CHANGE = 'Change these details', END = 'cancel: Yes, end this order'
const CANCEL = 'cancel: Yes, cancel and refund ₹2,46,100', LATE = 'cancel: Cancel and refund ₹2,46,100', SEND_BACK = 'return-wanted: Send', TERMS = 'The terms you agreed to at 11:40', ANOTHER = 'Order another piece with the same details'

describe('the order page while it waits (13.6)', () => {
  const open: Row = { state: 'awaiting', payBy: later(30), holdUntil: later(45) }
  it.each<[string, () => Row, string, string[]]>([
    ['waits', () => ({}), 'The piece is held for you. You have 30 minutes: please pay by 12:30 today, India time.', [PAY, MORE, LOOK, CHANGE, PAY, END]],
    ['waits, made to order', () => MADE, 'We have your details. Please pay by 12:30 today, India time. Until then the price stays as it is.', [PAY, MORE, LOOK, CHANGE, PAY, END]],
    ['had ten times more time', () => ({ moreTime: 10 }), 'The piece is held for you. You have 30 minutes: please pay by 12:30 today, India time.', [PAY, LOOK, CHANGE, PAY, END]],
    ['failed', () => ({ attempt: 'failed' }), `This attempt did not go through. Please look at your account first. If the money has left it, do not pay again: press “I need more time” and call us. If it has not, you can try again until 12:30. ${BANK}`, [PAY, MORE, LOOK, CHANGE, PAY, END]],
    ['taken', () => ({ attempt: 'taken' }), 'Your payment has reached Razorpay and is being confirmed. Please do not pay again.', [LOOK]],
    ['pending', () => ({ attempt: 'pending' }), `We have not yet heard from your bank. Please do not pay a second time. This page will say Paid as soon as we know. The piece stays held for you meanwhile. If the payment fails and money has left your account: w${BANK.slice(1)}`, [LOOK]],
    ['pending, made to order', () => ({ ...MADE, attempt: 'pending' }), `We have not yet heard from your bank. Please do not pay a second time. This page will say Paid as soon as we know. If the payment fails and money has left your account: w${BANK.slice(1)}`, [LOOK]],
    ['unknown', () => ({ attempt: 'unknown' }), 'We cannot see at the moment whether you have paid. If you have, please do not pay a second time. If you have not, please look again in a few minutes.', [LOOK]],
    ['no link yet', () => ({ linkId: null, linkUrl: null }), 'Payment is not available at the moment. We hold the piece for you until 12:45 today, India time. Please try again in a few minutes, or call us.', ['link: Try again', MORE, CHANGE, END]],
    ['no link yet, made to order', () => ({ ...MADE, linkId: null, linkUrl: null }), 'Payment is not available at the moment. Your order and its price stand until 12:45 today, India time. Please try again in a few minutes, or call us.', ['link: Try again', MORE, CHANGE, END]],
    // Whoever never had a link cannot have paid on it, also when Razorpay has not answered since. As soon as there is one, his time begins anew.
    ['no link yet, and Razorpay silent', () => ({ linkId: null, linkUrl: null, attempt: 'unknown' }), 'Payment is not available at the moment. We hold the piece for you until 12:45 today, India time. Please try again in a few minutes, or call us.', ['link: Try again', MORE]],
    ['no link yet, and the time over', () => ({ linkId: null, linkUrl: null, payBy: later(-20), holdUntil: later(-5), attempt: 'unknown' }), 'Payment is not available at the moment. Please try again in a few minutes, or call us.', ['link: Try again']],
    // A colleague has agreed on a bank transfer, and it is not certain yet that nobody pays on the link. Whoever read the account now could pay twice.
    ['a bank transfer, agreed on by half', () => ({ byTransfer: true, nextAskAt: later(2) }), 'We cannot see at the moment whether you have paid. If you have, please do not pay a second time. If you have not, please look again in a few minutes.', [LOOK, CHANGE, END]],
    ['a bank transfer, agreed on by half, and the time over', () => ({ byTransfer: true, nextAskAt: later(-1), payBy: later(-5), holdUntil: later(10) }), 'We cannot see at the moment whether you have paid. If you have, please do not pay a second time. If you have not, please look again in a few minutes.', [LOOK, END]],
    ['time over, hold not yet', () => ({ payBy: later(-5), holdUntil: later(10) }), 'The time to pay has ended. We are asking Razorpay whether a payment is still on its way. Please look again at 12:10 today, India time.', ['again: End this order and begin again', LOOK, END]],
    ['wrong', () => ({ attempt: 'wrong', paymentId: 'pay_wrong', number: null }), 'We are checking your payment and will call you today.', []],
  ])('%s', async (_, x, says, does) => {
    const o = await order({ ...open, ...x() }), p = await page(o)
    expect(p).toMatchObject({ h1: 'Check and pay', title: expect.stringMatching(/^Check and pay\. Your order, /), says, does, loose: [] })
    expect(p.text).toContain('Test order. No money is moving.'); expect(p.text).toContain('Step 2 of 3.'); expect(p.text).not.toContain('Test Bank')
    if (o.madeToOrder) expect(p.text).not.toMatch(/held for you|free again/)
  })
  it('shows everything he told us, what he pays and how, and where he can change it', async () => {
    const o = await order({ ...open, ...OTHER }), p = await page(o)
    for (const said of ['The link to this order and your receipt go to anitha.long@test.invalid. Not right? Change it.', 'Lotus ring Meera, 12 Rose Street, Town side, By the river, Kochi 682001, Kerala ₹2,46,100 including GST', 'If you pay today, the piece is with Meera by 9 January 2027 at the latest.',
      'Razorpay’s page opens. It asks for your phone number and e-mail once more. When you have paid, it brings you back here. If it gives you trouble, for example with a screen reader, call us.', 'By paying you confirm that you are 18 or older.', 'You get 30 minutes more. You can press this up to ten times.', 'Have you paid already?',
      '18 carat (750), 4.2 g of gold', 'Size 12, inner diameter 16.5 mm', 'Gold, 4.2 g of 18 carat (750) ₹37,821', 'GST at 3% ₹7,168', 'Insured delivery included', 'Price for 26 December 2026, at that day’s gold rate: ₹9,005 per gram of 18 carat (750).',
      'Your full name Anitha Test', 'Phone +91 98765 43210', 'When we can reach you After six', 'Who receives it Meera, 98765 00010', 'Your own address 7 Long Road, Dubai', 'What the courier should know Ring twice', 'PAN PAN ending 234F',
      'We add no fee. We never see or keep your card details.', 'If you do not agree with a payment, you can turn to your bank, or to Razorpay: Razorpay Payments', 'You buy from Test House LLP', 'The piece becomes free again, and nothing is charged.', 'Would you rather talk to us?']) expect(p.text).toContain(said)
    expect(p.html).toContain('<noscript>'); expect(p.html).not.toContain('ANITHA T')
    expect(p.blocks).toEqual([TERMS, 'End this order']); expect(p.links).toMatchObject({ [PAY]: 'https://rzp.io/i/made-up', 'Change it.': `/buy/${o.pieceCopy!.slug}?from=${o.token}`, [CHANGE]: `/buy/${o.pieceCopy!.slug}?from=${o.token}` })
    // The moment stands there for a machine as well, so that the page can add what the clock shows where he is.
    expect(p.html).toContain(`<time dateTime="${later(30)}">`)
  })
  it('says where it is collected, and nothing of an address', async () => {
    const p = await page(await order({ ...open, ...collect() }))
    for (const said of ['You collect it at Kochi ₹2,46,100', 'ready for you at Kochi by 9 January 2027 at the latest', 'Who may also collect it Deepa', 'State Kerala', 'Collected at a boutique']) expect(p.text).toContain(said)
    expect(p.text).not.toMatch(/Where it goes|What the courier/)
  })
  it('names the limit of a bank and what the house has written about paying, and helps out of the browsers of two apps', async () => {
    await setUp({ upiLimit: 100000, paymentNote: 'Some banks ask twice.' })
    const o = await order(open); now.agent = 'Mozilla/5.0 (iPhone) Instagram 300.0'
    const p = await page(o); now.agent = 'a browser'
    for (const said of ['Your bank may allow less in one day. Ask it to raise the limit, or call us and pay by bank transfer.', 'Some banks ask twice.', 'To pay by net banking, open this page in your usual browser.']) expect(p.text).toContain(said)
    await setUp({ upiLimit: 500000, paymentNote: null, bankDetails: null })
    const q = await page(o); expect(q.text).not.toMatch(/may allow less|asks? twice|usual browser/)
    await setUp({ upiLimit: 100000 }); expect((await page(o)).text).toContain('Ask it to raise the limit. ')
    await setUp({ upiLimit: 100000, bankDetails: 'Test Bank\nAccount 1' })
  })
  it('by bank transfer: the account only here and only in time, and no button of Razorpay', async () => {
    const o = await order({ ...open, byTransfer: true, linkId: null, linkUrl: null, payBy: days(2), holdUntil: days(2) }), p = await page(o)
    expect(p).toMatchObject({ h1: 'Pay by bank transfer', title: expect.stringMatching(/^Pay by bank transfer\. /), says: 'Please transfer ₹2,46,100 by the end of Monday, 28 December.', loose: [] })
    expect(p.text).toContain(`Test Bank Account 1 Write ${o.reference} as the purpose. We hold the piece for you until then. When we have seen the money, this page says Paid, and you get a confirmation by e-mail. The account stands only here: we never send it in an e-mail and never change it by telephone.`)
    expect(p.does.join()).not.toMatch(/Pay|more-time|look|link/); expect(p.text).not.toContain('Razorpay')
    const late = await page(await order({ ...open, byTransfer: true, linkId: null, linkUrl: null, payBy: days(-1), holdUntil: days(-1) }))
    expect(late).toMatchObject({ h1: 'Pay by bank transfer', says: 'We have not seen your transfer yet. If you have sent it, please call us, so that we can look for it.' }); expect(late.text).not.toContain('Test Bank')
  })
})

describe('the order page after payment and other endings (13.7)', () => {
  const paid: Row = { state: 'paid', paymentMethod: 'card' }, making = (): Row => ({ ...paid, ...MADE, ...taken(), state: 'making', agreed: 'Ring, size 14', workBegunAt: later(-60) }), was: Row = { promisedFirst: days(-2), promisedBy: days(-2) }
  const bought = (x: Row = {}): Row => ({ ...paid, state: 'cancelled', closedAt: later(-60), holdsPiece: null, number: `TEST2627-8${`${++n}`.padStart(3, '0')}`, paymentId: `pay_x${n}`, paidAmount: SUM, paidAt: days(-2), knownAt: days(-2), ...REFUND_BY, ...x })
  const sent: Row = { ...paid, state: 'sent', sentAt: days(-1) }, here: Row = { ...sent, state: 'delivered', deliveredAt: days(-1) }
  const BACK: [string, string][] = [['step', 'send'], ['step', 'came-back']], unwanted = { returnAskedAt: days(-1), returnWhy: 'mind', returnWish: 'money' } as Row
  it.each<[string, () => Row, [string, string, Partial<OrderEvent>?][], string, string, string[]]>([
    ['paid, ready', () => paid, [], 'Paid.', `We have received ₹2,46,100 for this piece. It is yours. ${RECEIPT}`, [CANCEL]],
    ['paid, made to order', () => ({ ...paid, ...MADE }), [], 'Paid.', `We have received ₹2,46,100. We call you about the size, then we begin. ${RECEIPT}`, [CANCEL]],
    ['paid late', () => ({ ...paid, paidLate: true }), [], 'Paid.', `We have received ₹2,46,100 for this piece. It is yours. Your bank confirmed your payment late. The piece is still here, so your order stands. ${RECEIPT}`, [CANCEL]],
    ['paid, and the mail has not left', () => paid, [['mail', 'paid', { to: 'buyer', tries: 1, problem: 'The mail server did not take it.' }]], 'Paid.', 'We have received ₹2,46,100 for this piece. It is yours. The e-mail to you has not gone out yet. Please keep the address of this page, or note your order number.', [CANCEL]],
    ['paid, the PAN once more', () => ({ ...paid, panWanted: true }), [], 'Paid.', `We have received ₹2,46,100 for this piece. It is yours. ${RECEIPT}`, ['pan: Send', CANCEL]],
    ['paid, being packed', () => ({ ...paid, ...taken(), packingAt: later(-10) }), [], 'Paid.', `We have received ₹2,46,100 for this piece. It is yours. ${RECEIPT}`, ['cancel-wish: I want to cancel']],
    ['paid, and he has asked to cancel', () => ({ ...paid, ...taken(), packingAt: later(-10) }), [['alarm', 'cancel-wish']], 'Paid.', `We have received ₹2,46,100 for this piece. It is yours. ${RECEIPT}`, []],
    ['paid, late', () => ({ ...paid, ...was, promisedBy: days(5) }), [], 'Paid.', `We have received ₹2,46,100 for this piece. It is yours. ${RECEIPT}`, [LATE]],
    ['about to begin', making, [], 'We are about to begin.', 'We make: Ring, size 14. If anything here is not right, tell us today. You can still cancel.', [CANCEL]],
    ['being made', () => ({ ...making(), workToldAt: later(-50) }), [], 'Your piece is being made.', 'Work began on 26 December 2026. We make: Ring, size 14. If anything here is not right, tell us today. We have been bound since you paid. Now you are bound too: you can no longer cancel because you change your mind. The piece is with you by 7 January 2027 at the latest.', []],
    ['being made, late', () => ({ ...making(), workToldAt: later(-50), ...was }), [], 'Your piece is being made.', 'Work began on 26 December 2026. We make: Ring, size 14. If anything here is not right, tell us today. We have been bound since you paid. Now you are bound too: you can no longer cancel because you change your mind.', [LATE]],
    ['on its way', () => sent, [], 'Your piece is on its way.', `It left us on 25 December 2026 by insured courier. The name of the courier and the number of the parcel are in the e-mail we sent you. You sign for it. ${PARCEL} Until it is in your hands the piece travels at our risk. You can still return it within 7 days after it has arrived.`, ['arrived: It has arrived']],
    ['on its way, made to order', () => ({ ...sent, ...MADE }), [], 'Your piece is on its way.', `It left us on 25 December 2026 by insured courier. The name of the courier and the number of the parcel are in the e-mail we sent you. You sign for it. ${PARCEL} Until it is in your hands the piece travels at our risk.`, ['arrived: It has arrived']],
    ['on its way to somebody else', () => ({ ...sent, ...OTHER }), [], 'Your piece is on its way.', 'It left us on 25 December 2026 by insured courier. The name of the courier and the number of the parcel are in the e-mail we sent you. Meera signs for it. Until it is in Meera’s hands the piece travels at our risk. You can still return it within 7 days after it has arrived.', ['arrived: It has arrived']],
    ['on its way, late', () => ({ ...sent, ...was }), [], 'Your piece is on its way.', `It left us on 25 December 2026 by insured courier. The name of the courier and the number of the parcel are in the e-mail we sent you. You sign for it. ${PARCEL} Until it is in your hands the piece travels at our risk. You can still return it within 7 days after it has arrived.`, ['arrived: It has arrived']],
    ['ready to collect', () => ({ ...sent, ...collect() }), [], 'Your piece is ready to collect.', 'It is ready for you at Test House Kochi, A street, Kochi. Open Monday to Saturday, 10:00 to 19:00, India time. Please bring a photo identity card and your order number; Deepa may also collect it.', [CANCEL]],
    ['the parcel has come back', () => ({ ...paid, ...taken() }), BACK, 'Your piece is back with us.', 'The parcel has come back. We will call you before we send it again.', [CANCEL]],
    ['the parcel has come back, made to order', () => ({ ...making(), workToldAt: later(-50) }), BACK, 'Your piece is back with us.', 'The parcel has come back. We will call you before we send it again.', []],
    ['the parcel has come back, and now he collects it', () => ({ ...paid, ...collect() }), BACK, 'Your piece is back with us.', 'The parcel has come back. You get an e-mail when it is ready to collect.', [CANCEL]],
    ['a parcel that he did not want has come back', () => ({ ...paid, ...taken(), ...unwanted }), [...BACK, ['alarm', 'return']], 'Your piece is back with us.', 'The parcel has come back. You told us on 25 December 2026 that you no longer want the piece. We will call you, and you get the full amount back.', [CANCEL]],
    ['a parcel that he did not want has come back, and now he does', () => ({ ...paid, ...taken(), ...unwanted }), [...BACK, ['alarm', 'return', { doneAt: later(-5) }]], 'Your piece is back with us.', 'The parcel has come back. We will call you before we send it again.', [CANCEL]],
    ['the parcel has come back after a repair', () => ({ ...here, ...taken(), ...unwanted, returnWhy: 'fault', returnWish: 'repair', repairSince: later(-60) }), BACK, 'Your piece is back with us.', 'The parcel has come back. We will call you before we send it again.', []],
    ['the parcel has come back and is on its way once more', () => sent, [...BACK, ['step', 'send']], 'Your piece is on its way.', `It left us on 25 December 2026 by insured courier. The name of the courier and the number of the parcel are in the e-mail we sent you. You sign for it. ${PARCEL} Until it is in your hands the piece travels at our risk. You can still return it within 7 days after it has arrived.`, ['arrived: It has arrived']],
    ['delivered', () => here, [], 'Delivered.', `${MIND} ${FAULT}`, [SEND_BACK]],
    ['collected', () => ({ ...here, ...collect() }), [], 'Collected.', `${MIND} ${FAULT}`, [SEND_BACK]],
    ['delivered, after the 7 days', () => ({ ...here, sentAt: days(-12), deliveredAt: days(-10) }), [], 'Delivered.', FAULT, [SEND_BACK]],
    ['delivered, made to order', () => ({ ...here, ...MADE }), [], 'Delivered.', FAULT, [SEND_BACK]],
    ['delivered, return asked for', () => ({ ...here, returnAskedAt: later(-30), returnWhy: 'fault', returnWish: 'repair' }), [['alarm', 'return']], 'Delivered.', 'You told us on 26 December 2026 that the piece is faulty, and that you would like a repair. We send an insured courier to collect it and call you today to agree the day. It costs you nothing. Please send no jewellery by ordinary post: it is not insured.', []],
    ['delivered, in repair', () => ({ ...here, ...taken(), returnAskedAt: days(-1), returnWhy: 'fault', returnWish: 'repair', repairSince: later(-60) }), [], 'Your piece is with us.', 'Your piece came to us on 26 December 2026 to be repaired. It costs you nothing. Deepa looks after it: +91 98000 00001. We will write to you when it leaves us again.', []],
    ['returned', () => ({ ...here, state: 'returned', returnWhy: 'mind', holdsPiece: null, ...REFUND_BY }), [], 'We have taken the piece back.', REFUND + NOT_YET, []],
    ['lost', () => ({ ...sent, state: 'returned', returnWhy: 'lost', holdsPiece: null, ...REFUND_BY }), [], 'Your piece did not arrive.', `We are sorry. ${REFUND}${NOT_YET}`, []],
    ['cancelled by the buyer', bought, [['step', 'cancel', { byWhom: 'Buyer' }]], 'This order is cancelled.', REFUND + NOT_YET, []],
    ['cancelled, refund under way', () => bought({ refundStartedAt: later(-10), refundSeen: SUM }), [['step', 'cancel', { byWhom: 'Buyer' }]], 'This order is cancelled.', 'The full amount goes back to the account or card you paid from. Your bank then needs up to 10 working days to show it. We started the refund on 26 December 2026.', []],
    ['cancelled, money back', () => bought({ refundStartedAt: days(-1), refundSeen: SUM, refunded: SUM, refundedAt: later(-10) }), [['step', 'cancel', { byWhom: 'Buyer' }]], 'This order is cancelled.', 'The full amount goes back to the account or card you paid from. Razorpay has sent ₹2,46,100 on 26 December 2026. Your bank may need some days to show it.', []],
    ['cancelled by the house', () => bought(taken()), [['step', 'end-paid', { byWhom: 'Deepa', text: 'the stone has come loose' }]], 'This order is cancelled.', `We have to cancel your order for Lotus ring, and we are sorry. The stone has come loose. ${REFUND} If you would like another of our pieces instead, call Deepa: +91 98000 00001. You can also turn to Test Officer: +91 98000 00003, help@test.invalid.${NOT_YET}`, []],
    ['expired', () => ({ state: 'expired' }), [], 'The time for this order has run out.', `Nothing has reached us, and the piece is free again. You can begin again; your details are kept for 7 days. ${RUN_OUT}`, ['Begin again']],
    ['expired, and nobody could pay', () => ({ state: 'expired', linkUrl: null }), [], 'The time for this order has run out.', 'Nothing has reached us, and the piece is free again. You can begin again; your details are kept for 7 days.', ['Begin again']],
    ['expired after an attempt that failed', () => ({ state: 'expired', attempt: 'failed' }), [], 'The time for this order has run out.', `The payment did not go through. Nothing has reached us, and the piece is free again. You can begin again; your details are kept for 7 days. ${RUN_OUT}`, ['Begin again']],
    ['expired, made to order', () => ({ state: 'expired', ...MADE }), [], 'The time for this order has run out.', `Nothing has reached us. You can begin again; your details are kept for 7 days. ${RUN_OUT.replace(' as long as the piece is free, and we write to you at once. If it is not free, the full amount goes back to you.', ', and we write to you at once.')}`, ['Begin again']],
    ['its money came too late', () => ({ state: 'cancelled', holdsPiece: null, number: null, paymentId: `pay_l${++n}`, paidAmount: SUM, paidAt: later(-90), knownAt: later(-10), ...REFUND_BY }), [['step', 'late', { ids: { why: 'sold' } }]], 'Your payment came after the time had ended.', `Your bank confirmed your payment of ₹2,46,100 to us only at 11:50 on 26 December, after the time had ended, and by then the piece had been sold. ${REFUND} We will call you today. We are sorry.${NOT_YET}`, []],
    ['ended by the buyer', () => ({ state: 'cancelled', holdsPiece: null }), [['step', 'cancel', { byWhom: 'Buyer' }]], 'This order has ended.', 'Nothing has been charged, and the piece is free again.', ['Begin again']],
    ['ended by the house', () => ({ state: 'cancelled', holdsPiece: null }), [['step', 'end', { byWhom: 'Deepa', text: 'The stone has come loose' }]], 'This order has ended.', 'We had to end your order for Lotus ring: The stone has come loose. Nothing has been charged. Please call us if you would still like this piece.', []],
    ['held for him', () => ({ state: 'held' }), [], 'This piece is held for you.', 'We hold Lotus ring for you until 12:00 on 28 December, India time. You can see it and buy it here, come to the boutique, or call us. We can help you on the telephone while you fill in the form.', ['Buy this piece']],
    ['held, and the time is over', () => ({ state: 'held', holdUntil: later(-5) }), [], 'This piece is held for you.', 'The time has ended. Please call us, and we will see whether the piece is still here.', []],
    ['the hold has ended', () => ({ state: 'released' }), [], 'This hold has ended.', 'Please ask us if you would still like the piece.', []],
    ['sold to him at the boutique', () => ({ state: 'sold' }), [], 'This piece has been sold to you at the boutique.', '', []],
  ])('%s', async (_, x, events, h1, says, does) => {
    const o = await order(x(), events), before = await payload.count({ collection: 'order-events' }), p = await page(o)
    expect(p).toMatchObject({ h1, says, loose: [] })
    expect(p.title.startsWith(`${h1.replace(/\.$/, '')}. Your order, `)).toBe(true); expect(p.title).not.toMatch(/Anitha|Lotus/)
    expect(p.does.filter((d) => !/^another/.test(d))).toEqual(does)
    // Its address may have been passed on: none of this may stand in what the server sends.
    for (const secret of Object.values(SECRET)) expect(p.html, secret).not.toContain(secret)
    if (o.madeToOrder) expect(p.text).not.toMatch(/free again|piece is free|held for you/)
    // Looking at it writes nothing.
    expect([await payload.count({ collection: 'order-events' }), ((await payload.findByID({ collection: 'orders', id: o.id })) as Order).updatedAt]).toEqual([before, o.updatedAt])
  })

  it('shows a paid order in full: number, piece, price with its parts, payment, where it goes, what happens next, seller', async () => {
    const { id: _, ...free } = aPiece({ slug: 'still-free', reference: 'R 999', huid: 'OP9999', liesAt: house.kochi } as Partial<Piece>); await house.make('pieces', free)
    const o = await order({ ...paid, ...OTHER, paymentMethod: 'upi', paidAt: later(-120), knownAt: later(-120), handler: user, handlerAt: house.kochi }, [['mail', 'added', { to: 'buyer', text: 'The ring is made one size wider.', doneAt: NOW.toISOString() }]]), p = await page(o)
    for (const said of [`Order ${o.number} (until you paid: ${o.reference}), 26 December 2026`, '18 carat (750), 4.2 g of gold', `Hallmark: HUID ${o.huid}. You can check it in the BIS Care app.`, '₹2,46,100 including GST', 'Labour ₹2,01,111', 'at that day’s gold rate: ₹9,005 per gram of 18 carat (750).',
      `Paid by UPI through Razorpay on 26 December 2026 at 10:00. Payment number ${o.paymentId}.`, 'Goes to Meera, Kochi, 682001. For another address, please call us.', 'We check the piece, pack it and hand it to an insured courier. Before it leaves, Deepa calls you or writes on WhatsApp from +91 98000 00001. It is with Meera by 7 January 2027 at the latest.',
      'Deepa looks after your order: +91 98000 00001', 'This now belongs to your order: “The ring is made one size wider.”', 'You can cancel without charge until we pack the piece. The full amount goes back', 'You buy from Test House LLP', 'We never call to ask for a card number, a one-time code or a second payment. Please print or save this page.', 'Would you rather talk to us?']) expect(p.text).toContain(said)
    expect(p.blocks).toEqual(['Cancel this order', TERMS, ANOTHER]); expect(each(p.html, 'option')).toContain('Lotus ring, R 999, ₹2,46,099')
    // A screen reader goes from heading to heading: nothing here belongs to the part above it.
    expect(each(p.html, 'h2')).toEqual(['Your order', 'What happens next', 'Cancel this order', TERMS, 'Who you buy from', ANOTHER, 'Would you rather talk to us?'])
  })
  it('says itself which number can be called: an iPhone would make a call of the number of an account, too', async () => {
    const o = await order({ ...paid, handler: user, handlerAt: house.kochi }), it_ = await import('@/app/(frontend)/order/[token]/page')
    expect(await it_.generateMetadata({ params: Promise.resolve({ token: o.token! }), searchParams: Promise.resolve({}) })).toMatchObject({ formatDetection: { telephone: false } })
    const called = async (x: { token?: string | null }) => [...(await page(x)).html.matchAll(/([\w ]+):? <a href="tel:([+\d]+)">/g)].map((m) => `${m[1].trim()} ${m[2]}`), BOTH = ['Kochi +919800000001', 'Calicut +919800000002']
    expect(await called(o)).toEqual(['Deepa calls you or writes on WhatsApp from +919800000001', 'Deepa looks after your order +919800000001', ...BOTH])
    // Whoever hears that his order cannot be kept finds in the same sentence whom he can call.
    const gone = await order(bought(taken()), [['step', 'end-paid', { byWhom: 'Deepa', text: 'the stone has come loose' }]])
    expect(await called(gone)).toEqual(['call Deepa +919800000001', 'You can also turn to Test Officer +919800000003', ...BOTH]); expect((await page(gone)).links['help@test.invalid']).toBe('mailto:help@test.invalid')
  })
  it('says what the way of delivery and of making changes', async () => {
    const texts = async (x: Row) => (await page(await order(x))).text
    expect(await texts({ ...paid, ...collect() })).toMatch(/You collect it at Kochi\..*You get an e-mail when it is ready, usually within 2 working days, by 7 January 2027 at the latest\..*until you have collected it\./)
    expect(await texts({ ...paid, ...MADE })).toMatch(/We call you about the size and your wishes\. When work begins, you get an e-mail that says what we make\..*You can cancel without charge until we write to you that work has begun\./)
    expect(await texts({ ...sent, ...OTHER })).toContain(`A text to pass on “A parcel for you comes with Test Courier in the next days. ${PARCEL}”`)
    expect(await texts({ ...sent })).not.toMatch(/For another address|A text to pass on/)
    expect(await texts({ ...bought({ byTransfer: true, paymentId: `bank:${++n}`, refundSeen: SUM, refunded: SUM, refundedAt: later(-10) }) })).toMatch(/We sent ₹2,46,100 to your account on 26 December 2026\..*Paid by bank transfer, seen on 24 December 2026\./)
  })
  it('asks whoever no longer wants what is on its way to refuse the parcel, and nobody to sign for it', async () => {
    const o = await order({ ...sent, ...OTHER, ...was, ...unwanted, sentAt: days(-3) }, [['alarm', 'return']]), p = await page(o), { seller } = await import('@/lib/cms'), { text } = await import('@/lib/orders/texts')
    expect(p.h1).toBe('Your piece is on its way.'); expect(p.says).toBe(`${words(text('returning', await seller(), o))} Please tell Meera too.`)
    expect(p.text).not.toMatch(/signs? for it|You can still return it|to pass on|have a photo identity card|If you no longer want it|You can wait for it/); expect(p.text).toContain('have not kept that date.')
    // It may be at his door all the same. Then he says so here, but that is not what we ask of him.
    expect(p.text).toContain('Has somebody taken it in all the same? It has arrived'); expect(p.html).not.toMatch(/btn primary[^>]*value="arrived"/); expect(p.does[0]).toBe('arrived: It has arrived')
    // What went out after he had told us is another parcel.
    expect((await page(await order({ ...sent, ...unwanted, returnAskedAt: days(-9), sentAt: days(-1) }))).says).toContain('You sign for it.')
  })
  it('announces no new parcel to whoever did not want the last one', async () => {
    const wants = async (done: string | null) => (await page(await order({ ...paid, ...taken(), ...was, promisedBy: days(5), ...unwanted }, [...BACK, ['alarm', 'return', { doneAt: done }]]))).text
    expect(await wants(null)).not.toMatch(/What happens next|we pack it|pack it and hand it|Goes to|If you wait|You can wait/); expect(await wants(null)).toContain('have not kept that date. Cancel and refund ₹2,46,100')
    expect(await wants(later(-5))).toMatch(/If you wait, you need do nothing\..*Goes to Anitha Test, Kochi, 682001\..*What happens next We check the piece, pack it and hand it to an insured courier\./)
  })
  it('says what a late order means, also for a piece that is made for him', async () => {
    const said = 'We promised your piece by 24 December 2026 and have not kept that date. You can wait for it, or cancel and get the full amount back.'
    expect((await page(await order({ ...paid, ...was, promisedBy: days(5) }))).text).toContain(`${said} If you wait, you need do nothing. The new date is 31 December 2026. Your right to cancel because of the first date stays.`)
    expect((await page(await order({ ...making(), workToldAt: later(-50), ...was }))).text).toContain(`${said} If you wait, you need do nothing. Cancel and refund ₹2,46,100`)
    expect((await page(await order({ ...sent, ...was }))).text).toContain(`${said} If you no longer want it, refuse the parcel or call us. You get the full amount back.`)
    // It was ready in time, so nothing is late because he has not come yet.
    expect((await page(await order({ ...sent, ...collect(), sentAt: days(-3), ...was }))).text).not.toContain('have not kept')
  })
  it('asks for the PAN once more and says why', async () => {
    const why = async (x: Row) => /PAN (We [^.]*\.|The law [^.]*\.) .*?Please type it exactly as it stands on the card, or call us\. If you would rather not type it, show us the card at a boutique\./.exec((await page(await order({ ...paid, panWanted: true, ...x }))).text)?.[1]
    expect([await why({}), await why({ panTail: null, paidLate: true }), await why({ panTail: null })]).toEqual(['We could not confirm the PAN you gave.', 'We deleted your PAN when the time ran out, and your order stands after all.', expect.stringMatching(/^The law asks for your PAN/)])
  })
  it('offers a change of mind only for a ready piece and only in time', async () => {
    const asks = async (x: Row) => { const p = await page(await order({ ...here, ...x })); return [...p.html.matchAll(/name="why"[^>]*value="([^"]*)"/g)].map((m) => m[1]).concat(/The 7 days to change your mind ended on [^.]*\./.exec(p.text)?.[0] ?? '', /possible until [0-9]+ [A-Z][a-z]+/.exec(p.text)?.[0] ?? '') }
    expect([await asks({}), await asks({ sentAt: days(-12), deliveredAt: days(-10) }), await asks(MADE)]).toEqual([['mind', 'fault', 'different', 'late', '', 'possible until 1 January'], ['fault', 'different', 'late', 'The 7 days to change your mind ended on 23 December.', ''], ['fault', 'different', 'late', '', '']])
  })
  it('gives money that came twice a line of its own', async () => {
    const p = await page(await order(paid, [['alarm', 'two-payments', { ids: { payment: 'pay_2', amount: SUM } }], ['step', 'second', { ids: { payment: 'pay_3', amount: SUM } }], ['alarm', 'two-payments', { ids: { payment: 'pay_4', amount: 100000 }, doneAt: NOW.toISOString() }]]))
    expect(p.says).toContain('We received ₹2,46,100 a second time on 26 December 2026. It goes back to the account or card it came from. A second payment of ₹2,46,100 was started on 26 December 2026. We did not collect it, and Razorpay returns it by itself. We received ₹1,000 a second time on 26 December 2026. It goes back to the account or card it came from. Razorpay has sent ₹1,000 on 26 December 2026.')
  })
  it('does not call it our refund when a bank has taken the money back, nor announces one while the bank decides', async () => {
    const lost = (amount: number): [string, string, Partial<OrderEvent>] => ['step', 'dispute-lost', { ids: { dispute: 'disp_1', payment: 'pay_1', amount } }], back = { dispute: 'lost', refundStartedAt: later(-10), refundSeen: SUM, refunded: SUM } as Row
    const settled = (sum: string) => `The dispute about your payment is settled, and ${sum} goes back to the account or card you paid from. Your bank may need some days to show it.`, says = async (x: Row, ...events: [string, string, Partial<OrderEvent>?][]) => (await page(await order(x, events))).says
    expect(await says({ ...here, ...back }, lost(SUM))).toBe(`${MIND} ${FAULT} ${settled('₹2,46,100')}`)
    // What had gone back before the dispute did come from Razorpay.
    expect(await says({ ...here, ...back, refundedAt: later(-10) }, lost(SUM - 100000))).toBe(`${MIND} ${FAULT} ${settled('₹2,45,100')} Razorpay has sent ₹1,000 on 26 December 2026. Your bank may need some days to show it.`)
    // Where money is owed, the sentence about the refund says it all.
    for (const x of [await says(bought({ ...back, refundedAt: later(-10) }), ['step', 'cancel'], lost(SUM)), await says(bought({ dispute: 'open' }), ['step', 'cancel'])]) expect(x).not.toMatch(/Razorpay|We started the refund|We have not started the refund|settled, and ₹/)
  })
  it('says what has become of the piece meanwhile, and offers it only while it can be bought', async () => {
    const o = await order({ state: 'expired', closedAt: days(-1) }), buyer = await order({ state: 'awaiting', payBy: later(10), holdUntil: later(25) }, [], o.piece)
    expect(await page(o)).toMatchObject({ says: `Nothing has reached us. Someone else is buying it at the moment. It may become free again at 12:25.${LINK} ${RUN_OUT}`, does: [] })
    const waits = await order({ state: 'expired', closedAt: later(-60), number: null, paymentId: `pay_w${++n}`, paidAmount: SUM, paidAt: later(-50), knownAt: later(-5) }, [], o.piece)
    expect(await page(waits)).toMatchObject({ h1: 'Your payment reached us late.', does: [], says: 'Your bank confirmed your payment of ₹2,46,100 to us only at 11:55 on 26 December, after the time had ended. Someone else is buying the piece at the moment, until 12:25. If it becomes free again, it is yours. If not, the full amount goes back to you. We write to you as soon as we know. Please do not pay again.' })
    await payload.update({ collection: 'orders', id: buyer.id, data: { state: 'paid', number: `TEST2627-9${++n}`, paymentId: `pay_b${n}`, paidAmount: SUM, paidAt: later(-1), knownAt: later(-1) } as never })
    expect(await page(o)).toMatchObject({ says: `Nothing has reached us. The piece has been sold in the meantime.${LINK} ${RUN_OUT}`, does: [] })
    await setUp({ on: false }); expect((await page(await order({ state: 'expired' }))).does).toEqual([]); await setUp({ on: true })
  })
  it('promises a call only until somebody has called, or until that day is over', async () => {
    const asked = { ...here, returnAskedAt: days(-1), returnWhy: 'mind' } as Row, too = { state: 'cancelled', holdsPiece: null, number: null, paidAmount: SUM, paidAt: days(-5), knownAt: days(-4), ...REFUND_BY } as Row, says = async (x: Row, ...events: NonNullable<Parameters<typeof order>[1]>) => (await page(await order({ ...x, ...('number' in x ? { paymentId: `pay_c${++n}` } : {}) }, events))).says
    expect(await says(asked, ['alarm', 'return'])).toContain('We send an insured courier to collect it and call you today to agree the day. It costs you nothing.')
    expect(await says(asked, ['alarm', 'return', { doneAt: later(-5) }])).toContain('We send an insured courier to collect it. It costs you nothing.')
    // Saturday, 26 December: on Friday evening he was told “tomorrow”. What was promised for Thursday is over.
    const late = (at: string): [string, string, Partial<OrderEvent>] => ['step', 'late', { ids: { why: 'sold' }, at }]
    for (const at of [later(-5), '2026-12-25T13:30:00.000Z']) expect(await says(too, late(at)), at).toContain('We will call you today. We are sorry.')
    const over = await says(too, late('2026-12-24T06:00:00.000Z')); expect(over).toContain('We are sorry.'); expect(over).not.toContain('call you')
  })
  it('goes on holding the piece for a client whose order ends unpaid, and says so', async () => {
    const hold = async (x: Row = {}) => order({ state: 'held', holdUntil: days(2), ...x }), STILL = 'We still hold the piece for you until 12:00 on 28 December, India time.'
    const one = await hold(), ended = await order({ state: 'cancelled', holdsPiece: null, cameFrom: one.id }, [['step', 'cancel', { byWhom: 'Buyer' }]], one.piece)
    expect(await page(ended)).toMatchObject({ h1: 'This order has ended.', says: `Nothing has been charged. ${STILL}`, does: ['Begin again'] })
    const two = await hold(), late = await order({ state: 'expired', cameFrom: two.id }, [], two.piece)
    expect(await page(late)).toMatchObject({ says: `Nothing has reached us. ${STILL} You can begin again; your details are kept for 7 days. ${RUN_OUT}`, does: ['Begin again'] })
    // While he orders, the hold has passed the piece on. It gets it back when the order ends.
    const three = await hold({ state: 'released' }), waits = await page(await order({ state: 'awaiting', payBy: later(30), holdUntil: later(45), cameFrom: three.id }, [], three.piece))
    expect(waits.text).toContain('Nothing is charged, and we go on holding the piece for you until 12:00 on 28 December, India time.'); expect(waits.text).not.toContain('becomes free again')
    // And while it is with his new order, the old one says of the piece what it says to everybody.
    const first = await order({ state: 'cancelled', holdsPiece: null, cameFrom: three.id }, [['step', 'cancel', { byWhom: 'Buyer' }]], three.piece)
    expect(await page(first)).toMatchObject({ says: `Nothing has been charged. Someone else is buying it at the moment. It may become free again at 12:45.${LINK}`, does: [] })
  })
  it('tells a client who has bought what we held for him that he has ordered it, and not that the hold has ended', async () => {
    const hold = await order({ state: 'released', closedAt: later(-5) }), his = await order({ ...paid, cameFrom: hold.id }, [], hold.piece), p = await page(hold)
    expect(p).toMatchObject({ h1: 'You have ordered this piece.', says: 'The link to your order is in your e-mail.', does: [] }); expect(p.title).toMatch(/^You have ordered this piece\. /); expect(p.html).not.toContain(his.token!)
    // Somebody else has bought it after the hold.
    const over = await order({ state: 'released', closedAt: days(-1) }); await order(paid, [], over.piece)
    expect(await page(over)).toMatchObject({ h1: 'This hold has ended.', says: 'Please ask us if you would still like the piece.' })
  })
  it('leads from a hold to the order that came of it, never from an order that ran out', async () => {
    const hold = await order({ state: 'released' }), next = await order({ state: 'awaiting', cameFrom: hold.id }, [], hold.piece), p = await page(hold)
    expect(p).toMatchObject({ h1: 'You are ordering this piece.', does: ['Go to your order'] }); expect(p.links['Go to your order']).toBe(`/order/${next.token}`)
    // The address of an order that ran out may lie in the mailbox of a stranger: a new order after it is for the buyer alone.
    const old = await order({ state: 'expired' }), after = await order({ state: 'awaiting', cameFrom: old.id }, [], old.piece); expect((await page(old)).html).not.toContain(after.token!)
  })
  it('after two years it is only a number, a day and a state', async () => {
    const o = await order({ ...here, sentAt: '2024-12-20T06:00:00.000Z', deliveredAt: '2024-12-25T06:00:00.000Z', paidAt: '2024-12-18T06:00:00.000Z', knownAt: '2024-12-18T06:00:00.000Z' }), p = await page(o)
    expect(p).toMatchObject({ h1: 'Delivered.', does: [] }); expect(p.text).toContain(`Order ${o.number}, 18 December 2024 For a copy of the papers, please ask us.`); expect(p.text).not.toMatch(/Lotus|₹|Kochi, 682001/)
  })
  it('says what came of the last step, only what is on its list, and only as long as it holds', async () => {
    const o = await order({ state: 'awaiting', payBy: later(40), holdUntil: later(55), moreTime: 1 }), said = async (x: Parameters<typeof page>[0], code: string) => (await page(x, code)).says.split(/ The piece is held| We have received/)[0]
    expect([await said(o, 'more-time'), await said(o, 'look'), await said(o, 'moved'), await said(o, 'fault')]).toEqual(['You have 30 minutes more: until 12:40.', 'We looked again. Nothing has reached us yet.', 'Your details are changed. The link in the first e-mail no longer works; the new one is on its way to an…@test.invalid.', 'Something went wrong on our side, and nothing was changed. Please try again, or call us.'])
    const p = await order(paid), plain = (await page(p)).says
    for (const code of ['more-time', 'paid', 'told', '<b>x</b>', 'cancel-wish', 'return-wanted']) expect((await page(p, code)).says, code).toBe(plain)
    // The wish to return stays on the order. Once the piece is here, or has gone out again after a repair, nothing more is noted.
    const wants: Row = { ...here, ...taken(), returnAskedAt: days(-1), returnWhy: 'fault', returnWish: 'repair' }, back = async (x: Row) => (await page(await order({ ...wants, ...x }), 'return-wanted')).says.startsWith('Thank you. We have noted it, and you get an e-mail.')
    expect([await back({}), await back({ repairSince: later(-60) }), await back({ sentAt: later(-30) }), await back({ state: 'returned', closedAt: later(-30), refundDue: SUM })]).toEqual([true, false, false, false])
  })
  // The browser's Back leads from Razorpay's page to the address with the answer, and the history does so days later.
  it('nobody reads “and pay” or “until 12:30” in the answer to a step who has perhaps paid, cannot pay, or has no time left', async () => {
    const shown = async (x: Row) => {
      const o = await order({ state: 'awaiting', payBy: later(30), holdUntil: later(45), ...x }), plain = (await page(o)).says, codes: string[] = []
      for (const code of ['place', 'link', 'more-time', 'not-extended', 'under-way', 'again']) if ((await page(o, code)).says !== plain) codes.push(code)
      return codes.join(', ')
    }
    expect({
      waits: await shown({}), failed: await shown({ attempt: 'failed' }), pending: await shown({ attempt: 'pending' }), unknown: await shown({ attempt: 'unknown' }),
      'no link': await shown({ linkId: null, linkUrl: null }), over: await shown({ payBy: later(-5) }), transfer: await shown({ byTransfer: true, linkId: null, linkUrl: null }),
    }).toEqual({ waits: 'place, link, more-time, not-extended', failed: 'more-time, not-extended', pending: 'under-way', unknown: 'under-way', 'no link': '', over: '', transfer: 'place' })
  })
  it('looks again by itself while Razorpay can have news, and not where only a person decides', async () => {
    const looks = async (x: Row) => (await page(await order({ state: 'awaiting', payBy: later(30), holdUntil: later(45), ...x }))).text.includes('It looks by itself.'), bank: Row = { byTransfer: true, linkId: null, linkUrl: null }
    expect({
      waits: await looks({}), pending: await looks({ attempt: 'pending' }), unknown: await looks({ attempt: 'unknown' }), 'no link': await looks({ linkId: null, linkUrl: null }), over: await looks({ payBy: later(-5) }), 'a transfer by half': await looks({ byTransfer: true, nextAskAt: later(2) }),
      wrong: await looks({ attempt: 'wrong', paymentId: 'pay_wrong_2', number: null }), transfer: await looks(bank), 'its time over': await looks({ ...bank, payBy: later(-5) }), paid: await looks({ state: 'paid' }),
    }).toEqual({ waits: true, pending: true, unknown: true, 'no link': true, over: true, 'a transfer by half': true, wrong: false, transfer: false, 'its time over': false, paid: false })
  })
  it('does not know an order that is not there, and says what to do', async () => {
    const it_ = await import('@/app/(frontend)/order/[token]/page'), props = { params: Promise.resolve({ token: 'f'.repeat(40) }), searchParams: Promise.resolve({}) }
    await expect(it_.default(props)).rejects.toMatchObject({ digest: expect.stringContaining('404') }); expect(((await it_.generateMetadata(props)).title as { absolute: string }).absolute).toMatch(/^We cannot find this order, /)
    const text = words(await draw((await import('@/app/(frontend)/order/[token]/not-found')).default() as never))
    expect(text).toContain('We cannot find this order. Please use the link in the last e-mail we sent you, or call us. If the e-mail address of the order was changed, the new link went to the new address. If you have just paid, please do not pay a second time: the payment reaches us even when this page does not open. Would you rather talk to us?')
  })
})

describe('what its buttons are sent to', () => {
  const press = async (token: string, form: Record<string, string>, accept = 'text/html') => {
    const { POST } = await import('@/app/(frontend)/order/[token]/step/route')
    const r = await POST(new Request(`http://localhost:3000/order/${token}/step`, { method: 'POST', body: new URLSearchParams(form), headers: { accept } }), { params: Promise.resolve({ token }) })
    return { status: r.status, to: r.headers.get('location'), json: r.headers.get('content-type')?.includes('json') ? await r.json() : null }
  }
  it('makes the step as the buyer and leads back with a word for what came of it, never with what was typed', async () => {
    const o = await order({ state: 'awaiting' }); now.answer = () => ({ ok: true, order: o, code: 'more-time' }) as unknown as Said
    expect(await press(o.token!, { do: 'more-time', why: 'typed' })).toMatchObject({ status: 303, to: `/order/${o.token}?said=more-time#now` }); expect(now.asked).toEqual([[o.id, 'more-time', { why: 'typed' }, { kind: 'buyer' }]])
    now.answer = () => ({ ok: false, code: 'under-way' }); expect((await press(o.token!, { do: 'cancel' })).to).toBe(`/order/${o.token}?said=under-way#now`)
    // The order may have a new address, and after “begin again” the form of the piece comes next.
    now.answer = () => ({ ok: true, order: { ...o, token: 'b'.repeat(40) }, code: 'again' }); expect((await press(o.token!, { do: 'again' })).to).toBe(`/buy/${o.pieceCopy!.slug}?from=${'b'.repeat(40)}`)
  })
  it('knows no other order, and leads to the form of another piece only by its name', async () => {
    const o = await order({ state: 'paid' })
    expect(await press('e'.repeat(40), { do: 'look' })).toMatchObject({ status: 303, to: '/order/unknown' })
    expect([(await press(o.token!, { do: 'another', piece: 'moon-ring' })).to, (await press(o.token!, { do: 'another', piece: '//else.invalid' })).to, (await press(o.token!, { do: 'another' })).to]).toEqual([`/buy/moon-ring?from=${o.token}`, `/order/${o.token}?said=missing#now`, `/order/${o.token}?said=missing#now`]); expect(now.asked).toEqual([])
  })
  it('says so when something breaks, and writes nothing private into the log', async () => {
    const o = await order({ state: 'awaiting' }), log = vi.spyOn(console, 'error').mockImplementation(() => {})
    now.answer = () => { throw new Error('insert failed for anitha.long@test.invalid') }
    expect((await press(o.token!, { do: 'cancel' })).to).toBe(`/order/${o.token}?said=fault#now`); expect(log).toHaveBeenCalled(); expect(JSON.stringify(log.mock.calls)).not.toContain('anitha'); log.mockRestore()
  })
  it('tells the page whether something has changed', async () => {
    const o = await order({ state: 'awaiting' }), look = () => press(o.token!, { do: 'look' }, 'application/json'), first = await look(); now.answer = () => ({ ok: true, order: o, code: 'look' })
    expect(first).toMatchObject({ status: 200, json: { mark: expect.any(String), says: expect.stringMatching(/^The piece is held for you\./) } }); expect((await look()).json.mark).toBe(first.json.mark); expect((await page(o)).html).not.toContain('undefined')
    await payload.update({ collection: 'orders', id: o.id, data: { state: 'paid', number: `TEST2627-6${++n}`, paymentId: `pay_n${n}`, paidAmount: SUM, paidAt: NOW.toISOString(), knownAt: NOW.toISOString(), holdsPiece: lockKey('test', o.piece) } as never })
    const then = await look(); expect(then.json.says).toBe('Your payment has arrived.'); expect(then.json.mark).not.toBe(first.json.mark); expect((await press('e'.repeat(40), { do: 'look' }, 'application/json')).status).toBe(404)
  })
})
