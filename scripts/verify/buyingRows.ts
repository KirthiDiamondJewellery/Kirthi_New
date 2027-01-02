import { getPayload } from 'payload'
import sharp from 'sharp'
import config from '../../src/payload.config'
import type { Order, Piece } from '../../src/lib/orders/contract'
import { pieceCopyOf, quoteOf } from '../../src/lib/orders/quote'
import { TERMS } from '../../src/lib/orders/texts'
import { modeNow, shopNow } from '../../src/lib/selling'
import { aHouse } from '../../tests/draw'
import { aPiece, orderFor } from '../../tests/shop'

/**
 * A house that sells online, and one order in every state its page can show (13.6 and 13.7), each with a piece of its own.
 * Some of these states take weeks to come about, so their rows are made by hand. This runs beside the site, on the
 * database of the run, and prints where each page is and what it has to say first.
 */
if (!/\/kirthi_\w*(verify|try|test)\w*$/.test(process.env.DATABASE_URL ?? '')) throw new Error('These rows belong into a database that is thrown away afterwards, and this is none.')

type Line = [kind: string, what: string, more?: object]
const payload = await getPayload({ config }), { make, kochi } = await aHouse(payload), mode = modeNow()
const now = new Date(), at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString(), day = (n: number) => at(n * 1440)
const pieces: Record<string, string> = {}, orders: { name: string; path: string; says: string }[] = []

const ring = (ground: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500"><rect width="1200" height="1500" fill="${ground}"/><ellipse cx="600" cy="850" rx="300" ry="330" fill="none" stroke="#caa14a" stroke-width="54"/><path d="M600 330 L720 450 L600 590 L480 450 Z" fill="#eef4f6" stroke="#8fa3ab" stroke-width="8"/></svg>`)).jpeg({ quality: 88 }).toBuffer()
const pictures: number[] = []
for (const [i, ground] of ['#c9d2d5', '#30404a'].entries()) pictures.push((await payload.create({ collection: 'media', data: { alt: 'A drawn ring on a plain ground', provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' } as never, file: { data: await ring(ground), name: `buying-${i}.jpg`, mimetype: 'image/jpeg', size: 1 } })).id as number)
const words = (text: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: null, textFormat: 0, children: [{ type: 'text', text, detail: 0, format: 0, mode: 'normal', style: '', version: 1 }] }] } })
const policies: Record<string, unknown> = {}
for (const [field, title] of [['returnsPage', 'Returns and cancelling'], ['deliveryPage', 'Delivery'], ['paymentPage', 'Prices and payment'], ['privacyPage', 'Privacy'], ['termsPage', 'Terms'], ['accessPage', 'Accessibility']]) policies[field] = await make('policies', { title, body: words('What applies.'), _status: 'published' })
await payload.updateGlobal({ slug: 'selling', data: { ...policies, gstin: '32ABCDE1234F1Z5', mobile: '+91 98000 00004', customerEmail: 'orders@test.invalid', checkFrom: day(-30), checkTo: day(-29), checkFixed: day(-28), signedOn: day(-27), checkedBy: 'Somebody', signedBy: 'The owner' } as never, context: { internal: true } })
await payload.updateGlobal({ slug: 'site-settings', data: { whatsapp: '+91 98000 00005' } as never })
const [email, password] = process.argv.slice(2), handler = await make('users', { email: 'deepa@test.invalid', password, role: 'editor', name: 'Deepa' })
await make('users', { email, password, role: 'owner', name: 'Verification' })
const [shop, rate, facts] = [await shopNow(payload), await payload.findGlobal({ slug: 'gold-rate', depth: 0 }), await payload.findGlobal({ slug: 'facts', depth: 0 })]

async function piece(name: string, x: Partial<Piece> = {}) {
  const n = Object.keys(pieces).length + 1, { id: _, ...full } = aPiece({
    liesAt: kochi, huid: `LK${`${n}`.padStart(4, '0')}`, reference: `R ${100 + n}`, metal: 'Yellow gold', category: 'Rings' as never, shortDescription: 'A ring with one diamond, set in a lotus of gold.', netWeight: 4.2, grossWeight: 4.5,
    certificateLab: 'IGI' as never, certificateNumber: `${123456000 + n}`, stones: [{ type: 'diamond', shape: 'Round', count: 1, carat: 0.75, colour: 'F', clarity: 'VVS1', origin: 'natural' }] as never,
    images: pictures.map((image, i) => ({ image, role: i ? 'detail' : 'hero' })) as never, ...x, slug: `buying-${name}`,
  })
  pieces[name] = `/shop/buying-${name}`
  return make('pieces', full)
}
/** An order of this piece as the site would have written it, and the lines of its trail that the page reads. */
async function order(name: string, says: string, id: number, x: Partial<Order>, trail: Line[] = []) {
  const p = (await payload.findByID({ collection: 'pieces', id, depth: 1 })) as Piece, { price, needsPan } = quoteOf({ piece: p, rate, facts, shop, lock: null, hold: true, now }), row = orderFor(id, { ...x, mode })
  const made = (await payload.create({ collection: 'orders', data: { ...row, amount: price!.total, ...(row.paidAmount ? { paidAmount: price!.total } : {}), pieceCopy: pieceCopyOf(p, shop), priceCopy: price, needsPan, ...(x.number === null ? { number: null } : {}) } as never })) as unknown as { id: number }
  for (const [kind, what, more] of trail) await payload.create({ collection: 'order-events', data: { order: made.id, kind, what, at: now.toISOString(), byWhom: 'Site', ...more } as never })
  orders.push({ name, says, path: `/order/${row.token}` })
  return made.id
}
const one = async (name: string, says: string, x: Partial<Order>, trail?: Line[], p?: Partial<Piece>) => order(name, says, await piece(name, p), x, trail)

await piece('ready'); await piece('to-order', { availability: 'made-to-order', promiseDays: 28, liesAt: null, huid: null }); await piece('dear', { labour: 500_000 }); await piece('enquiry', { sellingMode: 'enquire', leadTime: 'Six weeks' })
await piece('bare', { images: [], stones: [], certificateLab: null, certificateNumber: null, shortDescription: null, netWeight: null, grossWeight: null, isRing: false, sizes: null, ringInside: null })
await piece('long-name', { name: 'The necklace of forty-two rose-cut diamonds and rubies made for the wedding at Thiruvananthapuram', sizes: '12 and a half' })

const terms = { text: TERMS.ready, changed: '2026-12-01T00:00:00.000Z', agreedAt: at(-3) }
const buyer = { buyerName: 'Anitha Test', buyerEmail: 'anitha@test.invalid', reach: 'After six in the evening', delivery: 'courier', addressLine: '12 Rose Street', locality: 'Town side', landmark: 'By the river', pin: '682001', town: 'Kochi', stateCode: '32', panTail: '234F', terms } as Partial<Order>
const collects = { delivery: 'collect', collectAt: kochi, otherCollects: 'Deepa', addressLine: null, locality: null, landmark: null, pin: null, town: null, ownAddress: '12 Rose Street, Kochi 682001' } as Partial<Order>, other = { recipientName: 'Deepa', recipientPhone: '98000 00010', ownAddress: '7 Long Road, Dubai' }
const made = { madeToOrder: true, holdsPiece: null, wishes: 'Size 14, and the inside engraved' }, MADE = { availability: 'made-to-order', promiseDays: 28, liesAt: null, huid: null } as Partial<Piece>, taken = { handler, handlerAt: kochi } as Partial<Order>
const PAY = 'Check and pay', BANK = 'Pay by bank transfer', OUT = 'The time for this order has run out.', ENDED = 'This order has ended.', BACK = 'This order is cancelled.', sum = 246_099_00

// ---- Nothing has been paid yet ----
const waiting = { ...buyer, state: 'awaiting', payBy: at(28), holdUntil: at(43), linkUrl: 'https://payment.test/made-up' } as Partial<Order>, bank = { ...waiting, byTransfer: true, linkId: null, linkUrl: null, payBy: day(2), holdUntil: day(2) }
await one('waiting', PAY, waiting)
await one('waiting-made', PAY, { ...waiting, ...made }, [], MADE)
await one('waiting-collect', PAY, { ...waiting, ...collects })
await one('waiting-other', PAY, { ...waiting, ...other })
for (const attempt of ['failed', 'taken', 'pending', 'unknown', 'wrong'] as const) await one(attempt, PAY, { ...waiting, attempt })
await one('no-link', PAY, { ...waiting, linkId: null, linkUrl: null })
await one('over', PAY, { ...waiting, payBy: at(-3), holdUntil: at(40) })
await one('transfer', BANK, bank)
await one('transfer-over', BANK, { ...bank, payBy: day(-1), holdUntil: day(-1) })

// ---- It has ended without a payment that counts ----
const expired = { ...buyer, state: 'expired', closedAt: at(-60), linkUrl: waiting.linkUrl } as Partial<Order>, late = { paymentId: 'late', number: null, paidAmount: sum, paidAt: at(-50), knownAt: at(-5) } as Partial<Order>, noMail: Line = ['mail', 'time-over', { to: 'buyer', tries: 1, problem: 'The mail server did not take it.' }]
await one('expired', OUT, expired, [['step', 'expire']])
await one('expired-failed', OUT, { ...expired, attempt: 'failed' }, [['step', 'expire'], noMail])
const again = await piece('again')
await order('expired-sold', OUT, again, expired); await order('sold-by-another', 'Paid.', again, { ...buyer, state: 'paid', paidAt: at(-20), knownAt: at(-20) })
const wanted = await piece('wanted')
await order('expired-held', OUT, wanted, expired); await order('held-by-another', PAY, wanted, waiting); await order('money-waits', 'Your payment reached us late.', wanted, { ...expired, ...late }, [['step', 'money-waits']])
await one('too-late', 'Your payment came after the time had ended.', { ...expired, ...late, state: 'cancelled', refundDue: sum, refundBy: day(3), holdsPiece: null }, [['step', 'late', { ids: { why: 'sold' } }]])
await one('ended-by-buyer', ENDED, { ...expired, state: 'cancelled', holdsPiece: null }, [['step', 'cancel', { byWhom: 'Buyer' }]])
await one('ended-by-house', ENDED, { ...expired, state: 'cancelled', holdsPiece: null }, [['step', 'end', { byWhom: 'Deepa', text: 'The stone has come loose' }]])

// ---- Paid, until it has arrived ----
const paid = { ...buyer, state: 'paid', paymentMethod: 'card', paidAt: day(-1), knownAt: day(-1), promisedFirst: day(6), promisedBy: day(13) } as Partial<Order>, cancelled = { ...paid, state: 'cancelled', paymentId: 'paid', paidAmount: sum, closedAt: at(-60), refundDue: sum, refundBy: day(2), holdsPiece: null } as Partial<Order>
const byBuyer: Line = ['step', 'cancel', { byWhom: 'Buyer' }]
await one('paid', 'Paid.', paid)
await one('paid-made', 'Paid.', { ...paid, ...made }, [], MADE)
await one('paid-collect', 'Paid.', { ...paid, ...collects, ...taken }, [['mail', 'added', { to: 'buyer', text: 'The ring is made one size wider, at no cost.', doneAt: now.toISOString() }]])
await one('paid-twice', 'Paid.', { ...paid, paidLate: true }, [['alarm', 'two-payments', { ids: { payment: 'pay_two', amount: sum } }]])
await one('paid-pan', 'Paid.', { ...paid, panWanted: true })
await one('paid-packing', 'Paid.', { ...paid, ...taken, packingAt: at(-20) })
await one('paid-late', 'Paid.', { ...paid, ...taken, promisedFirst: day(-2), promisedBy: day(5), paidAt: day(-16), knownAt: day(-16) })
await one('paid-not-told', 'Paid.', paid, [['mail', 'paid', { to: 'buyer', tries: 1, problem: 'The mail server did not take it.' }]])
await one('cancelled', BACK, cancelled, [byBuyer])
await one('cancelled-started', BACK, { ...cancelled, refundStartedAt: at(-30), refundSeen: sum }, [byBuyer])
await one('cancelled-back', BACK, { ...cancelled, refundStartedAt: day(-1), refundSeen: sum, refunded: sum, refundedAt: at(-30) }, [byBuyer])
await one('cancelled-by-house', BACK, { ...cancelled, ...taken }, [['step', 'end-paid', { byWhom: 'Deepa', text: 'the stone has come loose and cannot be set again in time' }]])
const making = { ...paid, ...made, ...taken, state: 'making', agreed: 'Ring, size 14, yellow gold, the inside engraved “A and D”', workBegunAt: at(-60) } as Partial<Order>, sent = { ...paid, ...taken, state: 'sent', sentAt: at(-300), courier: 'Test Courier' } as Partial<Order>
await one('about-to-begin', 'We are about to begin.', making, [], MADE)
await one('being-made', 'Your piece is being made.', { ...making, workToldAt: at(-50) }, [], MADE)
await one('making-late', 'Your piece is being made.', { ...making, workToldAt: at(-50), promisedFirst: day(-2), promisedBy: day(-2) }, [], MADE)
await one('on-its-way', 'Your piece is on its way.', sent)
await one('on-its-way-other', 'Your piece is on its way.', { ...sent, ...other })
await one('to-collect', 'Your piece is ready to collect.', { ...sent, ...collects })

// ---- After that ----
const delivered = { ...sent, state: 'delivered', sentAt: day(-2), deliveredAt: at(-120), proofAt: at(-60) } as Partial<Order>, fault = { returnAskedAt: day(-1), returnWhy: 'fault', returnWish: 'repair' } as Partial<Order>, long = '2024-11-03T06:00:00.000Z'
await one('delivered', 'Delivered.', delivered)
await one('delivered-made', 'Delivered.', { ...delivered, ...made }, [], MADE)
await one('delivered-long', 'Delivered.', { ...delivered, sentAt: day(-12), deliveredAt: day(-10) })
await one('collected', 'Collected.', { ...delivered, ...collects })
await one('returning', 'Delivered.', { ...delivered, ...fault }, [['alarm', 'return']])
await one('in-repair', 'Your piece is with us.', { ...delivered, ...fault, repairSince: at(-60) })
await one('returned', 'We have taken the piece back.', { ...delivered, state: 'returned', returnWhy: 'mind', pieceHereAt: at(-60), refundDue: sum, refundBy: day(2), holdsPiece: null })
await one('lost', 'Your piece did not arrive.', { ...delivered, state: 'returned', deliveredAt: null, returnWhy: 'lost', refundDue: sum, refundBy: day(2), holdsPiece: null })
await one('long-over', 'Delivered.', { ...delivered, sentAt: long, deliveredAt: long, paidAt: long, knownAt: long })

// ---- Held for a client, or sold in the boutique ----
await one('held', 'This piece is held for you.', { ...taken, state: 'held', holdUntil: day(2) })
await one('held-over', 'This piece is held for you.', { ...taken, state: 'held', holdUntil: at(-30) })
const passed = await piece('passed'), hold = await order('ordering', 'You are ordering this piece.', passed, { state: 'released', holdUntil: day(2) })
await order('ordered', PAY, passed, { ...waiting, cameFrom: hold })
await one('hold-over', 'This hold has ended.', { state: 'released', closedAt: at(-30) })
await one('sold', 'This piece has been sold to you at the boutique.', { state: 'sold' })
const bought = await piece('bought'), was = await order('hold-ordered', 'You have ordered this piece.', bought, { state: 'released', closedAt: at(-30) })
await order('bought-from-hold', 'Paid.', bought, { ...paid, cameFrom: was })
const kept = await piece('kept'), still = await order('held-again', 'This piece is held for you.', kept, { ...taken, state: 'held', holdUntil: day(2) })
await order('ended-held', ENDED, kept, { ...expired, state: 'cancelled', holdsPiece: null, cameFrom: still }, [byBuyer])

// ---- A parcel that nobody took in, or that he did not want any more ----
const refused = { returnAskedAt: at(-30), returnWhy: 'mind', returnWish: 'money' } as Partial<Order>, HERE = 'Your piece is back with us.', home: Line[] = [['step', 'send'], ['step', 'came-back']]
await one('unwanted', 'Your piece is on its way.', { ...sent, ...other, ...refused }, [['alarm', 'return']])
await one('back-here', HERE, { ...paid, ...taken }, home)
await one('back-made', HERE, { ...making, workToldAt: at(-50) }, home, MADE)
await one('back-unwanted', HERE, { ...paid, ...taken, ...refused }, [...home, ['alarm', 'return']])
// A colleague has agreed on a bank transfer, and Razorpay has not yet said that its link is closed.
await one('transfer-half', PAY, { ...waiting, byTransfer: true, nextAskAt: at(2) })

console.log('ROWS ' + JSON.stringify({ pieces, orders }))
process.exit(0)
