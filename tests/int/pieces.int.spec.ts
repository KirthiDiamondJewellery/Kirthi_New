import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { moment } from '@/lib/orders/words'
import { missedPlans } from '@/lib/plans'
import { clearAway } from '@/lib/tidy'
import config from '@/payload.config'
import type { Order } from '@/payload-types'
import { orderFor } from '../shop'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** What keeps two pages from selling one piece, sent the way the admin sends it. */
let payload: Payload
const token: Record<string, string> = {}
const ask = async (method: string, path: string, data?: unknown, who = 'editor') => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', authorization: `JWT ${token[who]}` }, body: data === undefined ? undefined : JSON.stringify(data) }) })
  const json = (await r.json().catch(() => ({}))) as { doc?: Record<string, unknown> & { id: number }; errors?: { message: string }[] }
  return { status: r.status, doc: json.doc, says: (json.errors ?? []).map((e) => e.message).join(' ') }
}
let n = 0
const named = (data: object) => ({ name: `Piece ${++n}`, _status: 'published', ...data })
const publish = (data: object) => ask('POST', '/pieces?depth=0', named(data))
const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
const onSite = async (id: number) => (await payload.findByID({ collection: 'pieces', id, depth: 0 })) as unknown as Record<string, unknown>

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const [name, role] of [['owner', 'owner'], ['editor', 'editor'], ['contributor', 'contributor']] as const) {
    const account = { email: `${name}@pieces.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, role } })
    token[name] = ((await (await handleEndpoints({ config, request: new Request('http://localhost/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).json()) as { token: string }).token
  }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('one page is one piece', () => {
  it('a HUID stands in capitals, one for each part, and nothing else is taken for one', async () => {
    const pair = await publish({ huid: ' ab12cd , ef34gh ' })
    expect([pair.status, pair.doc?.huid]).toEqual([201, 'AB12CD, EF34GH'])
    // Two of them are written as they lie on the counter, one for each earring.
    for (const [i, huid] of ['kd61aa/kd61ab', 'kd61aa & kd61ab', 'kd61aa and kd61ab', 'kd61aa + kd61ab'].entries()) expect((await publish({ huid: huid.replaceAll('61', `6${i + 1}`) })).doc?.huid).toBe(`KD6${i + 1}AA, KD6${i + 1}AB`)
    for (const huid of ['AB12C', 'AB12CDE', 'AB-2CD', 'BIS 750', 'KD70AA, KD70AA']) expect([huid, (await publish({ huid })).status]).toEqual([huid, 400])
    expect((await publish({ huid: '' })).doc?.huid).toBeNull()
  })
  it('a HUID that stands on another page of the site already is refused, and the page is named', async () => {
    const set = await publish({ name: 'Lotus set', huid: 'KD77AA, KD77AB' })
    const says = 'This HUID already stands on “Lotus set” (/shop/lotus-set). One piece can have only one page.'
    const pendant = await publish({ name: 'Lotus pendant', huid: 'kd77ab' })
    expect([pendant.status, pendant.says]).toEqual([400, expect.stringContaining(says)])
    // Being written it may stand twice, and the page it stands on can be changed as before.
    const draft = await ask('POST', '/pieces?draft=true&depth=0', { name: 'Lotus pendant', huid: 'KD77AB', _status: 'draft' })
    expect(draft.status).toBe(201)
    expect((await ask('PATCH', `/pieces/${set.doc!.id}`, { shortDescription: 'A set.', _status: 'published' })).status).toBe(200)
    expect((await ask('PATCH', `/pieces/${draft.doc!.id}`, { _status: 'published' })).says).toContain(says)
    // Once the first is off the site, the number is free.
    await payload.update({ collection: 'pieces', id: set.doc!.id, data: { _status: 'draft' } })
    expect((await ask('PATCH', `/pieces/${draft.doc!.id}`, { _status: 'published' })).status).toBe(200)
  })
  it('so is the second of two that go on the site at the same moment: by two people, from the list, or by two plans', async () => {
    const draft = async (huid: string) => (await ask('POST', '/pieces?draft=true&depth=0', { name: `Piece ${++n}`, huid, _status: 'draft' })).doc!.id
    const states = async (...ids: number[]) => (await Promise.all(ids.map(onSite))).map((p) => p._status).sort()
    const people = await Promise.all([publish({ huid: 'KD78AA' }), publish({ huid: 'KD78AA' })])
    expect(people.map((r) => `${r.status} ${r.says}`).sort()).toEqual(['201 ', expect.stringMatching(/^400 .*This HUID already stands on “Piece \d+”/)])
    const [one, two] = [await draft('KD79AA'), await draft('KD79AA, KD79AB')], list = await ask('PATCH', `/pieces?where[id][in][0]=${one}&where[id][in][1]=${two}`, { _status: 'published' })
    expect([list.says, await states(one, two)]).toEqual([expect.stringContaining('This HUID already stands on'), ['draft', 'published']])
    const [three, four] = [await draft('KD80AA'), await draft('KD80AA')]
    for (const id of [three, four]) await payload.jobs.queue({ task: 'schedulePublish', input: { type: 'publish', doc: { relationTo: 'pieces', value: id } } as never, waitUntil: new Date(Date.now() - 60_000) })
    await payload.jobs.run({ silent: true })
    expect([await states(three, four), (await missedPlans(payload)).map((p) => p.reason)]).toEqual([['draft', 'published'], [expect.stringContaining('This HUID already stands on')]])
    await payload.delete({ collection: 'payload-jobs', where: { id: { exists: true } } })
  })
  it('so is the number of a certificate, unless another laboratory gave it', async () => {
    const report = { certificateLab: 'GIA', certificateNumber: '2141438171' }
    await publish({ name: 'Solitaire', ...report })
    const says = 'This certificate number already stands on “Solitaire” (/shop/solitaire). One piece can have only one page.'
    expect((await publish(report)).says).toContain(says)
    expect((await publish({ certificateNumber: '2141438171' })).says).toContain(says)
    expect((await publish({ ...report, certificateLab: 'IGI' })).status).toBe(201)
    // A blank that came along with the number hides nothing.
    const copied = await publish({ certificateLab: 'GIA', certificateNumber: ' 2141438171\n' }), other = await publish({ certificateLab: 'GIA', certificateNumber: ' GIA  77 ' })
    expect([copied.status, copied.says, other.doc?.certificateNumber]).toEqual([400, expect.stringContaining(says), 'GIA 77'])
    // Nor does another way of writing it.
    expect((await publish({ certificateLab: 'IGI', certificateNumber: 'LG 614318888' })).status).toBe(201)
    for (const certificateNumber of ['LG614318888', 'lg-614 318 888']) expect([certificateNumber, (await publish({ certificateLab: 'IGI', certificateNumber })).says]).toEqual([certificateNumber, expect.stringContaining('This certificate number already stands on')])
  })
  it('so is one of several numbers that stand in one box, however they are divided', async () => {
    const three = { certificateLab: 'GIA', certificateNumber: '2216549871, 2216549872 and 2216549873' }
    await publish({ name: 'Trilogy', ...three })
    const says = 'This certificate number already stands on “Trilogy” (/shop/trilogy). One piece can have only one page.'
    for (const certificateNumber of ['2216549872', '7216549870; 2216549873', '2216549871 & 7216549871', 'GIA 1/2, 2216549873']) expect([certificateNumber, (await publish({ certificateLab: 'GIA', certificateNumber })).says]).toEqual([certificateNumber, expect.stringContaining(says)])
    // A number that has a stroke in itself stays one number, and shares nothing with another that ends in the same way.
    expect([(await publish({ certificateNumber: 'KDL 7 / A' })).status, (await publish({ certificateNumber: 'KDL 9 / A' })).status]).toEqual([201, 201])
  })
  it('a copy has none of these numbers, and so can be published', async () => {
    const ring = await publish({ name: 'Ring to copy', huid: 'ZZ11YY', certificateNumber: '55' })
    const copy = await ask('POST', `/pieces/${ring.doc!.id}/duplicate?draft=true&depth=0`, { _status: 'draft' })
    expect(copy.doc).toMatchObject({ huid: null, certificateNumber: null })
    expect((await ask('PATCH', `/pieces/${copy.doc!.id}`, { _status: 'published' })).status).toBe(200)
  })
})

describe('a fixed price', () => {
  const says = 'Please type the fixed price a second time. It is new, or differs by more than a fifth from the last one.'
  it('is typed twice when it is new, or differs by more than a fifth from the one on the site', async () => {
    const first = await publish({ price: 246100 }), wrong = await publish({ price: 246100, priceAgain: 24610 })
    expect([first.status, first.says, wrong.status, wrong.says]).toEqual([400, expect.stringContaining(says), 400, expect.stringContaining(says)])
    const { doc } = await publish({ price: 246100, priceAgain: 246100 })
    expect(await onSite(doc!.id)).toMatchObject({ price: 246100, priceAgain: null })
    const change = async (data: object) => (await ask('PATCH', `/pieces/${doc!.id}`, { _status: 'published', ...data })).status
    // A fifth more, exactly, is no slip of a finger. A rupee beyond is asked about, and what is on the site stays.
    expect([await change({ price: 295320 }), await change({ price: 354385 }), (await onSite(doc!.id)).price]).toEqual([200, 400, 295320])
    expect([await change({ price: 354385, priceAgain: 354385 }), await change({ shortDescription: 'Nothing about the price.' })]).toEqual([200, 200])
    // The second price says yes once. It does not stand there for the next one.
    expect(await change({ price: 99000 })).toBe(400)
    expect(await change({ price: null })).toBe(200)
    expect(await change({ price: 354385 })).toBe(400)
  })
  it('is in whole rupees, because the page shows whole rupees, and what it shows is what is charged', async () => {
    for (const price of [0, 0.001, 246100.4, -5]) expect([price, await publish({ price, priceAgain: price })]).toEqual([price, { status: 400, doc: undefined, says: expect.stringContaining('Price > Fixed price instead (Rs, including GST)') }])
  })
  it('is compared with the one on the site, not with a draft', async () => {
    const { doc } = await publish({ price: 100000, priceAgain: 100000 })
    await ask('PATCH', `/pieces/${doc!.id}?draft=true`, { price: 1000000, _status: 'draft' })
    expect((await ask('PATCH', `/pieces/${doc!.id}`, { _status: 'published' })).says).toContain(says)
  })
  it('is not new when the piece comes back to the site, whichever way it went', async () => {
    const { doc } = await publish({ price: 100000, priceAgain: 100000, availability: 'made-to-order', promiseDays: 14 }), at = `/pieces/${doc!.id}`, back = async (data: object = {}) => (await ask('PATCH', at, { _status: 'published', ...data })).status
    await ask('PATCH', at, { _status: 'draft' })
    // What was typed meanwhile is still compared, with what stood there before.
    expect([(await onSite(doc!.id))._status, await back({ price: 1000000 }), await back({ price: 100000 })]).toEqual(['draft', 400, 200])
    await ask('PATCH', at, { deletedAt: soon(0) }); await ask('PATCH', `${at}?trash=true`, { deletedAt: null, _status: 'draft' })
    expect([(await onSite(doc!.id))._status, await back()]).toEqual(['draft', 200])
  })
  it('is asked for once more by nobody when the site itself saves', async () => {
    const saved = await payload.create({ collection: 'pieces', data: named({ price: 5000 }) as never })
    expect(saved.price).toBe(5000)
  })
})

it('of a diamond it is said whether it is natural or laboratory-grown', async () => {
  const stones = [{ type: 'Ruby' }, { type: 'Round diamonds' }, { type: 'Diamond', origin: 'natural' }, { type: 'DIAMOND' }]
  const r = await publish({ stones })
  expect([r.status, r.says]).toEqual([400, expect.stringContaining('Say of each diamond whether it is natural or laboratory-grown: Stones, row 2 and row 4.')])
  expect((await publish({ stones: stones.map((s) => ({ origin: 'laboratory-grown', ...s })) })).status).toBe(201)
  expect((await ask('POST', '/pieces?draft=true', { name: 'Being written', stones, _status: 'draft' })).status).toBe(201)
  // Polki is a diamond that is not cut.
  expect((await publish({ stones: [{ type: 'Emerald' }, { type: 'Uncut polkis' }] })).says).toContain('Say of each diamond, Polki too, whether it is natural or laboratory-grown: Stones, row 2.')
})

describe('an amount that is no amount in rupees is refused', () => {
  const field = (name: string) => payload.collections.pieces.config.flattenedFields.find((f) => f.name === name) as unknown as { validate: (v: unknown, o: object) => unknown }
  it('labour that can only be a per cent, or a part of a rupee, because the price would then leave it out', async () => {
    const labour = 'Write the labour of the whole piece in rupees, for example 11200. For a per cent of the gold, or rupees for each gram, choose that under “How it is reckoned”.', amount = 'Write the whole amount in rupees, for example 120000.'
    const says = (name: string, value: unknown) => field(name).validate(value, { ...field(name), data: {}, siblingData: {} })
    expect([0.14, 14, 99.5, -100].map((v) => says('labour', v))).toEqual(Array(4).fill(labour))
    expect([null, undefined, 0, 100, 11200.5].map((v) => says('labour', v))).toEqual(Array(5).fill(true))
    for (const name of ['diamondValue', 'colouredStoneValue', 'hallmarkCharge']) expect([name, ...[0.25, -1, null, 0, 1, 45].map((v) => says(name, v))]).toEqual([name, amount, amount, true, true, true, true])
    const r = await publish({ labour: 14 })
    expect([r.status, r.says]).toEqual([400, expect.stringContaining('Price > Labour')])
  })
  it('a figure that a programme sends as text with a comma in it, of which only what stands before the comma would count', async () => {
    const good = { goldWeight: 4.2, goldPurity: '18kt', diamondValue: 250000, labour: 18000 }, { doc } = await publish(good), at = `/pieces/${doc!.id}`, no = (written: string) => `“${written}” is not a number. Send 120000 or 4.2, without commas and without a unit.`
    for (const [name, written] of [['goldWeight', '4,2'], ['diamondValue', '2,50,000'], ['labour', '18 000'], ['price', '1,20,000'], ['hallmarkCharge', '45 Rs']]) expect([name, await ask('PATCH', at, { [name]: written })]).toMatchObject([name, { status: 400, says: no(written) }])
    expect([(await publish({ ...good, diamondValue: '2,50,000' })).says, (await ask('PATCH', `/pieces?where[id][equals]=${doc!.id}`, { diamondValue: '2,50,000' })).says]).toEqual([no('2,50,000'), no('2,50,000')])
    expect(await onSite(doc!.id)).toMatchObject(good)
    // A number in quotation marks is one, and nothing empties a box.
    expect([(await ask('PATCH', at, { labour: '19000.50', hallmarkCharge: '' })).status, (await onSite(doc!.id)).labour]).toEqual([200, 19000.5])
  })
  it('labour that is reckoned from the gold, on a piece without gold or with a fixed price, and what to do is said', async () => {
    const gold = { goldWeight: 4.2, goldPurity: '18kt', labour: 14 }
    for (const labourBy of ['gram', 'percent']) {
      const good = await publish({ ...gold, labourBy }), at = `/pieces/${good.doc!.id}`
      expect([good.status, good.doc!.labourBy]).toEqual([201, labourBy])
      expect([(await publish({ ...gold, labourBy, goldPurity: 'none', goldWeight: null })), await ask('PATCH', at, { goldPurity: 'none' }), await ask('PATCH', at, { price: 90000, priceAgain: 90000, _status: 'published' })].map((r) => [r.status, /Price > How it is reckoned/.test(r.says)])).toEqual(Array(3).fill([400, true]))
      expect((await ask('PATCH', at, { price: 90000, priceAgain: 90000, labourBy: 'amount', labour: 0, _status: 'published' })).status).toBe(200)
    }
    expect((await publish({ ...gold, labour: 301, labourBy: 'percent' })).says).toContain('Price > Labour')
    // What was there before this could be chosen, and what is sent without it, is one amount.
    expect((await publish({ ...gold, labour: 11200 })).doc!.labourBy).toBe('amount')
  })
})

describe('a piece comes off the site', () => {
  const ring = async (data: object = {}) => (await publish(data)).doc!.id
  const has = (piece: number, x: Partial<Order>) => payload.create({ collection: 'orders', data: orderFor(piece, x) })
  const ended = (order: { id: number }) => payload.update({ collection: 'orders', id: order.id, data: { state: 'released', holdsPiece: null, closedAt: soon(0) } })
  const down = (id: number, who?: string) => ask('PATCH', `/pieces/${id}?depth=0&unpublishAllLocales=true`, { _status: 'draft' }, who), trash = (id: number) => ask('PATCH', `/pieces/${id}`, { deletedAt: soon(0) })
  /** The button on the tab “Sold or held”: a plain form. */
  const hide = async (id: number, who = 'editor') => {
    const r = await handleEndpoints({ config, request: new Request(`http://localhost/api/pieces/${id}/now`, { method: 'POST', headers: { authorization: `JWT ${token[who]}` }, body: new URLSearchParams({ do: 'hide' }) }) })
    return `${r.status} ${r.headers.get('location') ?? ''}`
  }
  const state = async (id: number) => { const p = await payload.findByID({ collection: 'pieces', id, depth: 0, trash: true }); return p.deletedAt ? 'in the trash' : p._status }
  /** A plan for a minute ago, carried out now, and what the first screen says of it afterwards. */
  const planned = async (id: number) => {
    const job = await payload.jobs.queue({ task: 'schedulePublish', input: { type: 'unpublish', doc: { relationTo: 'pieces', value: id } } as never, waitUntil: new Date(Date.now() - 60_000) })
    await payload.jobs.runByID({ id: job.id, silent: true })
    return [await state(id), ...(await missedPlans(payload)).map((p) => p.reason)]
  }
  const ASKS = 'Has it been sold? Then press “Sold in the boutique” on the tab “Sold or held”. If it is only to be hidden, press “Take it off the site” there.'

  it('on its own tab while it is free, because perhaps it has been sold, and not by the button of the form', async () => {
    const [one, two] = [await ring(), await ring()], list = await ask('PATCH', `/pieces?where[id][in][0]=${one}&where[id][in][1]=${two}`, { _status: 'draft' })
    expect([await down(one), list.says, await state(one), await state(two)]).toMatchObject([{ status: 400, says: ASKS }, expect.stringContaining(ASKS), 'published', 'published'])
    // A draft of a change is no such thing, and a contributor presses neither of the two.
    expect((await ask('PATCH', `/pieces/${one}?draft=true`, { shortDescription: 'New words', _status: 'draft' })).status).toBe(200)
    expect([await hide(one, 'contributor'), await state(one)]).toEqual([`303 /admin/collections/pieces/${one}/now?said=not-now`, 'published'])
    expect([await hide(one), await state(one)]).toEqual([`303 /admin/collections/pieces/${one}/now?said=hide`, 'draft'])
    // An order whose time has run out by itself is in nobody's way. A plan has been thought about before, and so has the trash.
    await has(two, { payBy: soon(-20), holdUntil: soon(-5) })
    expect([(await down(two)).says, await planned(two)]).toEqual([ASKS, ['draft']])
    const three = await ring()
    expect([(await trash(three)).status, await state(three)]).toEqual([200, 'in the trash'])
  })
  it('and no form that stood open before puts it back, not even the same person’s', async () => {
    const id = await ring(), form = await payload.findByID({ collection: 'pieces', id, depth: 0, draft: true })
    expect(await hide(id)).toBe(`303 /admin/collections/pieces/${id}/now?said=hide`)
    const late = await ask('PATCH', `/pieces/${id}?depth=0`, { ...form, savedFrom: 'phone', _status: 'published' })
    expect([late.status, late.says, await state(id)]).toEqual([409, expect.stringMatching(/^You changed this .*on another screen/), 'draft'])
  })
  it('by that button at any time once it is sold, or when it is made to order', async () => {
    const [sold, bought, made] = [await ring(), await ring(), await ring({ availability: 'made-to-order' })]
    await has(sold, { state: 'sold' }); await has(bought, { state: 'delivered' })
    for (const id of [sold, bought, made]) expect([(await down(id)).says, await state(id)]).toEqual(['', 'draft'])
  })
  it('in no way at all while somebody can pay for it, or while it is held for a client', async () => {
    const [paying, held] = [await ring(), await ring()], [byWhen, holdUntil] = [soon(20), soon(60 * 24)]
    const order = await has(paying, { payBy: byWhen, holdUntil: soon(35) }), hold = await has(held, { state: 'held', holdUntil })
    const waits = `Order ${order.reference} (/admin/collections/orders/${order.id}) is waiting for payment until ${moment(new Date(byWhen))}. End it first.`, isHeld = `It is held for a client until ${moment(new Date(holdUntil))}. End the hold first (/admin/collections/pieces/${held}/now).`
    for (const [id, says] of [[paying, waits], [held, isHeld]] as const) {
      expect([(await down(id)).says, (await trash(id)).says]).toEqual([says, says])
      expect([await planned(id), await hide(id)]).toEqual([['published', says], `303 /admin/collections/pieces/${id}/now?said=${id === paying ? 'buyer-paying' : 'not-now'}`])
      await payload.delete({ collection: 'payload-jobs', where: { id: { exists: true } } })
    }
    // A bank that says nothing keeps the piece past its time, and so does a client: first a person looks. Then nobody is in the way.
    await payload.update({ collection: 'orders', id: order.id, data: { payBy: soon(-20), holdUntil: soon(-5), attempt: 'pending' } }); await payload.update({ collection: 'orders', id: hold.id, data: { holdUntil: soon(-5) } })
    expect([(await down(paying)).says, (await trash(held)).says]).toEqual([expect.stringMatching(/ is waiting for payment\. End it first\.$/), expect.stringMatching(/^It is held for a client\. End the hold first/)])
    await ended(order); await ended(hold)
    expect([await planned(paying), (await trash(held)).status]).toEqual([['draft'], 200])
  })
  it('for good only while it has never had an order, also at night', async () => {
    const [ordered, never] = [await ring(), await ring()]
    await has(ordered, { state: 'expired' })
    const says = 'This piece has an order. Take it off the site instead.', month = new Date(Date.now() + 31 * 86_400_000)
    expect([(await ask('DELETE', `/pieces/${ordered}`)).says, await state(ordered)]).toEqual([says, 'published'])
    for (const id of [ordered, never]) expect((await trash(id)).status).toBe(200)
    expect((await ask('DELETE', `/pieces/${ordered}?trash=true`)).says).toBe('This piece has an order, so it stays in the trash.')
    const warned = vi.spyOn(payload.logger, 'warn')
    await clearAway(payload, month)
    const left = await payload.find({ collection: 'pieces', where: { id: { in: [ordered, never] } }, trash: true, depth: 0 })
    expect([left.docs.map((p) => p.id), warned.mock.calls]).toEqual([[ordered], []])
    warned.mockRestore()
  })
})
