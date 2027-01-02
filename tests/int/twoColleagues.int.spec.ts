import { text as read } from 'node:stream/consumers'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Order } from '@/lib/orders/contract'
import { lockKey } from '@/lib/orders/rules'
import config from '@/payload.config'
import { aPiece, orderFor } from '../shop'

/**
 * Two people look at the same screen, and one of them is faster. Each form is sent just as it stood on the screen it was
 * opened with: whatever it brings along unseen has to come from there, and the real steps answer.
 */
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
vi.mock('@payloadcms/ui', () => ({ SetStepNav: () => null, useField: () => ({ setValue: () => undefined }) }))
const { OrderView } = await import('@/components/admin/OrderView'), { PieceNowTab } = await import('@/components/admin/PieceNow'), { ShopCards } = await import('@/components/admin/ShopCards')

let payload: Payload, kochi: number
type Who = 'owner' | 'editor'
const HOUSE = 'http://localhost:3000', users = {} as Record<Who, { id: number; name: string; role: string }>, token = {} as Record<Who, string>, soon = () => new Date(Date.now() + 3 * 24 * 3600_000).toISOString()
const make = async (collection: string, data: object) => ((await payload.create({ collection: collection as 'orders', data: data as never, overrideAccess: true, depth: 0 })) as { id: number }).id
const draw = async (node: unknown) => (await read((await prerenderToNodeStream(node as never)).prelude as never)).replace(/<!--.*?-->/g, '')
const orderScreen = async (id: number, who: Who = 'editor') => draw(await OrderView({ doc: { id }, payload, searchParams: {}, user: users[who] } as never))
const pieceScreen = async (id: number, who: Who = 'editor') => draw(await PieceNowTab({ doc: { id }, hasPublishedDoc: true, payload, searchParams: {}, user: users[who] } as never))
const row = async (id: number) => (await payload.findByID({ collection: 'orders', id, depth: 0, overrideAccess: true, showHiddenFields: true })) as Order
const latest = async (on: number) => (await payload.find({ collection: 'orders', where: { piece: { equals: on } }, sort: '-id', limit: 1, depth: 0 })).docs[0].id

const plain = (s: string) => s.replace(/&#x27;/g, '\'').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
/** The form with this button, as a browser would send it: what stands in its boxes, and what it brings along unseen. */
function formOf(html: string, button: string) {
  const form = [...html.matchAll(/<form[^>]*action="([^"]+)"[^>]*>([^]*?)<\/form>/g)].find(([, , inner]) => inner.includes(`>${button}</button>`))
  if (!form) throw new Error(`There is no button “${button}” on this screen.`)
  const of = (tag: string, name: string) => { const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`)); return m ? plain(m[1]) : undefined }, typed: Record<string, string> = {}
  for (const [tag] of form[2].matchAll(/<input[^>]*>/g)) if (!/type="(radio|checkbox)"/.test(tag) || / checked=""/.test(tag)) typed[of(tag, 'name')!] = of(tag, 'value') ?? ''
  for (const [, tag, inner] of form[2].matchAll(/<textarea([^>]*)>([^]*?)<\/textarea>/g)) typed[of(tag, 'name')!] = plain(inner)
  for (const [, tag, inner] of form[2].matchAll(/<select([^>]*)>([^]*?)<\/select>/g)) typed[of(tag, 'name')!] = of(inner.match(/<option[^>]*selected=""[^>]*>/)?.[0] ?? '', 'value') ?? ''
  return { path: form[1], typed }
}
/** Presses this button of a screen that was opened before. Where it leads is the answer. */
async function press(screen: string, button: string, typed: Record<string, string> = {}, who: Who = 'editor') {
  const { path, typed: stands } = formOf(screen, button)
  const r = await handleEndpoints({ config, request: new Request(HOUSE + path, { method: 'POST', headers: { authorization: `JWT ${token[who]}` }, body: new URLSearchParams({ ...stands, ...typed }) }) })
  return new URL(r.headers.get('location') ?? '/nowhere', HOUSE).searchParams.get('said')
}
let n = 0
const piece = async () => { const { id: _, ...p } = aPiece({ name: `Ring ${++n}`, slug: `two-${n}`, huid: `TW${`${n}`.padStart(4, '0')}`, liesAt: kochi }); return make('pieces', p) }
/** Paid by bank transfer, so that nobody has to ask Razorpay. */
const paid = async (x: Partial<Order> = {}) => {
  const on = await piece(), o = orderFor(on, { state: 'paid', mode: 'live', addressLine: '12 Old Road', locality: 'Ernakulam', pin: '682031', town: 'Kochi', stateCode: '32', byTransfer: true, paymentId: 'bank', handler: users.editor.id, handlerAt: kochi, ...x })
  return make('orders', { ...o, paymentId: `bank:TWO${n}`, pieceCopy: { id: on, slug: `two-${n}`, name: `Ring ${n}`, days: 14, stones: [], hallmark: 'huid', liesAt: kochi } })
}
const PARCEL = { billNumber: 'K 17', huid: 'AB12CD', how: 'phone', courier: 'Test Courier', tracking: 'T 100', declared: '2,46,100', seal: 'S 9', film: 'on' }, CALLED = { how: 'phone', called: 'on' }
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_live_two'); vi.stubEnv('SMTP_HOST', '')
  for (const [role, name] of [['owner', 'Anu'], ['editor', 'Meera']] as const) {
    const account = { email: `${role}@two.invalid`, password: 'a long enough pass phrase' }
    users[role] = { id: await make('users', { ...account, role, name }), name, role }
    token[role] = ((await (await handleEndpoints({ config, request: new Request(`${HOUSE}/api/users/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).json()) as { token: string }).token
  }
  kochi = await make('boutiques', { name: 'Test House Kochi', slug: 'two-kochi', locality: 'Kochi', streetAddress: 'A street', phone: '+91 98000 00001', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' })
  await payload.updateGlobal({ slug: 'selling', data: { courierName: 'Test Courier', courierContract: 'C 1', courierLimit: 1000000, courierInsurer: 'Test Insurer' } as never, context: { internal: true } })
}, 120_000)
afterAll(async () => { vi.unstubAllEnvs(); await payload.db.destroy?.() })

describe('somebody else was faster', () => {
  it('a correction from an older screen does not bring the old address back', async () => {
    const id = await paid(), first = await orderScreen(id), second = await orderScreen(id)
    expect(await press(first, 'Correct the details', { addressLine: '7 New Road', ...CALLED }, 'owner')).toBe('correct')
    expect(await press(second, 'Correct the details', { phone: '+91 98470 11111', ...CALLED })).toBe('changed-meanwhile')
    expect(await row(id)).toMatchObject({ addressLine: '7 New Road', phoneClean: '919800000009' })
    // On the screen of now it goes through, and the address stays.
    expect(await press(await orderScreen(id), 'Correct the details', { phone: '+91 98470 11111', ...CALLED })).toBe('correct')
    expect(await row(id)).toMatchObject({ addressLine: '7 New Road', phoneClean: '919847011111' })
  })
  it('a parcel that was packed for the old address does not count as sent to the new one', async () => {
    const id = await paid({ packingAt: new Date().toISOString() }), packed = await orderScreen(id)
    expect(await press(packed, 'Correct the details', { addressLine: '7 New Road', ...CALLED }, 'owner')).toBe('correct')
    expect(await press(packed, 'The courier has the parcel', { ...PARCEL, billDate: today() })).toBe('changed-meanwhile')
    expect(await row(id)).toMatchObject({ state: 'paid', sentAt: null })
    expect(await press(await orderScreen(id), 'The courier has the parcel', { ...PARCEL, billDate: today() })).toBe('send')
    expect(await row(id)).toMatchObject({ state: 'sent', addressLine: '7 New Road' })
  })
  it('a button for one client does nothing to the hold of the next', async () => {
    const on = await piece(), hold = async (name: string) => { expect(await press(await pieceScreen(on), 'Hold for a client', { name, phone: '98000 00021' })).toBe('hold'); return latest(on) }
    const one = await hold('First Client'), tab = await pieceScreen(on), screen = await orderScreen(one)
    await payload.db.updateOne({ collection: 'orders', id: one, data: { holdUntil: new Date(Date.now() - 1000).toISOString() } } as never)
    const card = await draw(await ShopCards({ payload, user: users.editor }))
    expect(await press(await pieceScreen(on), 'End the hold', {}, 'owner')).toBe('end-hold')
    const two = await hold('Second Client')
    for (const [where, button] of [[tab, 'End the hold'], [screen, 'End the hold'], [tab, 'Sold to this client'], [screen, '24 hours more'], [card, 'Sold to this client']] as const) expect([button, await press(where, button)]).toEqual([button, 'changed-meanwhile'])
    expect(await row(two)).toMatchObject({ state: 'held', buyerName: 'Second Client', holdsPiece: lockKey('live', on) })
    expect(Date.parse((await row(two)).holdUntil!)).toBeLessThan(Date.parse(soon()) + 1000)
  })
  it('a piece that was sold again in the meantime is not put back on sale', async () => {
    const on = await piece(), sell = async () => expect(await press(await pieceScreen(on), 'Sold in the boutique')).toBe('sold')
    await sell()
    const mistaken = await pieceScreen(on)
    expect(await press(mistaken, 'Back on sale', {}, 'owner')).toBe('back-on-sale')
    await sell()
    expect(await press(mistaken, 'Back on sale')).toBe('changed-meanwhile')
    expect(await row(await latest(on))).toMatchObject({ state: 'sold', holdsPiece: lockKey('live', on) })
  })
})
