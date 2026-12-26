import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'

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
    for (const huid of ['AB12C', 'AB12CDE', 'AB-2CD', 'BIS 750']) expect([huid, (await publish({ huid })).status]).toEqual([huid, 400])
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
  it('so is the number of a certificate, unless another laboratory gave it', async () => {
    const report = { certificateLab: 'GIA', certificateNumber: '2141438171' }
    await publish({ name: 'Solitaire', ...report })
    const says = 'This certificate number already stands on “Solitaire” (/shop/solitaire). One piece can have only one page.'
    expect((await publish(report)).says).toContain(says)
    expect((await publish({ certificateNumber: '2141438171' })).says).toContain(says)
    expect((await publish({ ...report, certificateLab: 'IGI' })).status).toBe(201)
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
  it('is compared with the one on the site, not with a draft', async () => {
    const { doc } = await publish({ price: 100000, priceAgain: 100000 })
    await ask('PATCH', `/pieces/${doc!.id}?draft=true`, { price: 1000000, _status: 'draft' })
    expect((await ask('PATCH', `/pieces/${doc!.id}`, { _status: 'published' })).says).toContain(says)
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
})
