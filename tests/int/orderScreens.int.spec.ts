import { text as read } from 'node:stream/consumers'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { signTime } from '@/lib/enquiry'
import type { Actor, NewEvent, Order, Said } from '@/lib/orders/contract'
import { lockKey, newReference, newToken, orderNow, together } from '@/lib/orders/rules'
import { RAN } from '@/lib/orders/staffEndpoints'
import { near } from '@/lib/orders/words'
import { KV, mailServer } from '@/lib/selling'
import config from '@/payload.config'
import { aPiece, NOW, orderFor } from '../shop'

/**
 * The buttons of staff, from the request of the browser to its answer, and the screens they stand on. What a step does is
 * tested where it is written. Here somebody stands in for it, so that it can be seen what reaches it and what does not.
 */
type Input = Record<string, string>
const theirs = vi.hoisted(() => ({ step: vi.fn(), claim: vi.fn(), tidy: vi.fn(), books: vi.fn() }))
vi.mock('@/lib/orders/steps', () => ({ step: theirs.step }))
vi.mock('@/lib/orders/claim', () => ({ claim: theirs.claim }))
vi.mock('@/lib/orders/tidy', () => ({ tidy: theirs.tidy }))
vi.mock('@/lib/orders/books', () => ({ books: theirs.books }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
// The library the admin is made of brings stylesheets, which only a browser reads.
vi.mock('@payloadcms/ui', () => ({ SetStepNav: () => null, useField: () => ({ setValue: () => undefined }) }))
const { Dashboard } = await import('@/components/admin/Dashboard'), { OrderNeedsCell, OrderView } = await import('@/components/admin/OrderView')
const { PieceNow, PieceNowCell, PieceNowTab } = await import('@/components/admin/PieceNow'), { SellingCheck, SellingPanel } = await import('@/components/admin/SellingPanel')

// The orders of the tests are of the days around this one. By the clock of the machine they would all be late from 8 January 2027 on.
vi.useFakeTimers({ toFake: ['Date'], now: NOW })
let payload: Payload
const HOUSE = 'http://localhost:3000', users: Record<string, { id: number; name: string; role: string }> = {}, token: Record<string, string> = {}
const PAN = 'ABCPT1234K', ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
type How = { json?: boolean; login?: Record<string, string>; many?: boolean }
/** A form as a browser sends it: without any script one line of text, with our script in parts and asking for an answer that a script can read. */
async function press(who: string | null, path: string, fields: Input, { json, login }: How = {}) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  const r = await handleEndpoints({ config, request: new Request(`${HOUSE}/api${path}`, { method: 'POST', headers: { ...(login ?? (who ? { authorization: `JWT ${token[who]}` } : {})), ...(json ? { accept: 'application/json' } : {}) }, body: json ? form : new URLSearchParams(fields) }) })
  const body = await r.text()
  return { status: r.status, to: r.headers.get('location'), body, answer: () => JSON.parse(body) as { to?: string; says?: string }, headers: r.headers }
}
const make = async (collection: string, data: object) => ((await payload.create({ collection: collection as 'orders', data: data as never, overrideAccess: true, showHiddenFields: true, depth: 0 })) as { id: number }).id
let n = 0
const piece = (name: string, x: object = {}) => { const { id: _, ...p } = aPiece({ name, slug: `piece-${++n}`, huid: `SC${`${n}`.padStart(4, '0')}`, liesAt: null, ...x }); return make('pieces', p) }
/** Each has a buyer of its own, unless it says otherwise: the screen looks for more orders of the same person. */
const order = async (name: string, x: Partial<Order>, events: NewEvent[] = []) => {
  const id = await piece(name), made = await make('orders', { ...orderFor(id, { buyerEmail: `buyer-${n}@screens.invalid`, phoneClean: `9198${`${n}`.padStart(8, '0')}`, ...x }), title: name, pieceCopy: { id, slug: `piece-${n}`, name, days: 14, stones: [], hallmark: 'huid' } })
  await together(payload, async (t) => { for (const e of events) await t.write({ ...e, order: made }) })
  return { id: made, piece: id }
}
const row = async (id: number) => (await orderNow(payload, { id }))!
const draw = async (node: unknown) => (await read((await prerenderToNodeStream(node as never)).prelude as never)).replace(/<!--.*?-->/g, '')
/** What somebody reads on a screen, line by line. */
const lines = (html: string) => html.replace(/<(style|script)[^]*?<\/\1>/g, '').replace(/(<h1>[^<]*)<span>([^<]*)<\/span>/g, '$1$2').replace(/<\/?(p|h[1-6]|li|ul|ol|div|section|summary|button|label|dt|dd|legend|small|header|details|form|span|option)[^>]*>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').split('\n').map((l) => l.trim()).filter(Boolean)
const board = async (who: string) => draw(await Dashboard({ payload, user: users[who] as never }))
const cards = async (who: string) => { const html = await board(who); return Object.fromEntries([...html.matchAll(/<section class="kd-card[^>]*>([^]*?)<\/section>/g)].map((m) => { const [title, ...rest] = lines(m[1]); return [title.replace(/ ?\S*$/, (x) => (/\d|Open|Trial|Closed/.test(x) ? '' : x)), rest] })) as Record<string, string[]> }
const view = async (id: number, who: string, searchParams: object = {}) => draw(await OrderView({ doc: { id }, payload, searchParams, user: users[who] } as never))
const tab = async (id: number, who: string, searchParams: object = {}, hasPublishedDoc = true) => draw(await PieceNowTab({ doc: { id }, hasPublishedDoc, payload, searchParams, user: users[who] } as never))
/** The names of the buttons on a screen, each once. */
const buttons = (html: string) => [...new Set([...html.matchAll(/<(?:summary|button)[^>]*>([^<]+)</g)].map((m) => m[1]))]

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const [role, name] of [['owner', 'Anu'], ['editor', 'Meera'], ['contributor', 'Ravi']] as const) {
    const account = { email: `${role}@screens.invalid`, password: 'a long enough pass phrase' }
    users[role] = { id: await make('users', { ...account, role, name }), name, role }
    token[role] = ((await (await handleEndpoints({ config, request: new Request(`${HOUSE}/api/users/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).json()) as { token: string }).token
  }
}, 120_000)
beforeEach(() => {
  for (const f of Object.values(theirs)) f.mockReset()
  theirs.step.mockImplementation(async (_: unknown, id: number, name: string): Promise<Said> => ({ ok: true, code: name as 'take', order: (await row(id)).order }))
  theirs.claim.mockImplementation(async (_: unknown, _id: number, name: string): Promise<Said> => ({ ok: true, code: name as 'sold', order: {} as Order }))
  vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
afterAll(async () => { vi.useRealTimers(); await payload.db.destroy?.() })

describe('a button on an order', () => {
  let paid: { id: number; piece: number }
  beforeAll(async () => { paid = await order('Lotus ring', { state: 'paid' }) })
  const at = () => `/orders/${paid.id}/step`

  it('is for the owner and for editors', async () => {
    expect([(await press(null, at(), { do: 'take' })).status, (await press('contributor', at(), { do: 'take' })).status]).toEqual([403, 403])
    expect(theirs.step).not.toHaveBeenCalled()
    expect((await press('editor', at(), { do: 'take', boutique: '1' })).status).toBe(303)
    // Who has pressed comes from the login, and never from the form.
    expect(theirs.step.mock.calls.map((c) => c.slice(1))).toEqual([[paid.id, 'take', { boutique: '1' }, { kind: 'staff', id: users.editor.id, name: 'Meera', role: 'editor' } satisfies Actor]])
  })
  it('cannot be pressed by another site, although the browser sends the login along', async () => {
    const cookie = `payload-token=${token.owner}`
    for (const from of [{ origin: 'https://elsewhere.test' }, { origin: 'null' }, { 'sec-fetch-site': 'cross-site' }, {}] as Record<string, string>[]) expect([from, (await press(null, at(), { do: 'take' }, { login: { cookie, ...from } })).status]).toEqual([from, 403])
    for (const [path, name] of [[`/pieces/${paid.piece}/now`, 'back-on-sale'], ['/globals/selling/run', 'resume'], ['/globals/selling/proof', 'send']]) expect([path, (await press(null, path, { do: name }, { login: { cookie, origin: 'https://elsewhere.test' } })).status]).toEqual([path, 403])
    expect([theirs.step.mock.calls.length, theirs.claim.mock.calls.length]).toEqual([0, 0])
    expect((await press(null, at(), { do: 'take' }, { login: { cookie, origin: HOUSE } })).status).toBe(303)
  })
  it('brings its reader back to the order, and the address says which step it was and nothing that was typed', async () => {
    const plain = await press('editor', at(), { do: 'note', text: 'The buyer is called Test.' }), script = await press('editor', at(), { do: 'note', text: 'The same.' }, { json: true })
    expect([plain.status, plain.to, script.status, script.answer()]).toEqual([303, `/admin/collections/orders/${paid.id}?said=note`, 200, { to: `/admin/collections/orders/${paid.id}?said=note` }])
  })
  it('says no beside itself when nothing has changed, so that what was typed can stay', async () => {
    theirs.step.mockResolvedValue({ ok: false, code: 'missing', with: { fields: 'billNumber,huid' } } satisfies Said)
    const typed = { do: 'send', courier: 'Test Courier' }
    expect((await press('editor', at(), typed, { json: true })).answer()).toEqual({ says: 'Please fill in: “Number of the bill”, “HUID, as it is engraved”.' })
    const { to } = await press('editor', at(), typed)
    expect(to).toBe(`/admin/collections/orders/${paid.id}?said=missing&step=send&fields=billNumber%2Chuid`)
    expect(lines(await view(paid.id, 'editor', { said: 'missing', step: 'send', fields: 'billNumber,huid' }))[0]).toBe('Please fill in: “Number of the bill”, “HUID, as it is engraved”.')
    // What has changed in the meantime has to be looked at anew, so the whole screen comes again.
    theirs.step.mockResolvedValue({ ok: false, code: 'changed-meanwhile' } satisfies Said)
    expect((await press('editor', at(), typed, { json: true })).answer()).toEqual({ to: `/admin/collections/orders/${paid.id}?said=changed-meanwhile` })
  })
  it('does nothing when its step is not possible now, whatever the browser still shows', async () => {
    for (const name of ['deliver', 'back-on-sale', 'paid-by-transfer', 'end', 'done', 'pay', 'expire', '', 'constructor']) expect([name, (await press('owner', at(), { do: name })).to]).toEqual([name, expect.stringMatching(/\?said=not-now$/)])
    // Only the owner says that money went back another way.
    const back = await order('Lost ring', { ...orderFor(1, { state: 'paid' }), state: 'cancelled', closedAt: ago(60), refundDue: 24610000, pieceHereAt: ago(30) })
    expect([(await press('editor', `/orders/${back.id}/step`, { do: 'refunded-otherwise', bankRef: 'x' })).to, theirs.step.mock.calls.length]).toEqual([expect.stringMatching(/not-now$/), 0])
    expect([(await press('owner', '/orders/2000000000/step', { do: 'take' })).status, (await press('owner', '/orders/x/step', { do: 'take' })).status]).toEqual([404, 404])
    expect([(await press('owner', `/orders/${back.id}/step`, { do: 'refunded-otherwise', bankRef: 'x' })).to]).toEqual([expect.stringMatching(/said=refunded-otherwise$/)])
  })
  it('says that the bill has another State only when it has', async () => {
    const correct = async (from: string, to: string) => { theirs.step.mockImplementation(async () => ({ ok: true, code: 'correct', order: { ...(await row(paid.id)).order, stateCode: to } })); await payload.update({ collection: 'orders', id: paid.id, data: { stateCode: from } as never, overrideAccess: true }); return (await press('editor', at(), { do: 'correct' })).to!.split('?')[1] }
    expect([await correct('32', '32'), await correct('32', '29')]).toEqual(['said=correct', 'said=correct&state=1'])
  })
})

describe('the PAN of a buyer', () => {
  const withPan = () => order('River necklace', { state: 'paid', needsPan: true, panSealed: payload.encrypt(PAN), dobSealed: payload.encrypt('1985-03-14'), panTail: '234K', panName: 'Anitha Test' })
  const shown = (who: string) => async (_: unknown, id: number): Promise<Said> => { await together(payload, async (t) => { await t.write({ order: id, kind: 'shown', what: 'show-pan', by: users[who].id, byWhom: users[who].name }) }); return { ok: true, code: 'show-pan', order: (await row(id)).order } }

  it('is shown only after it was written down who has opened it', async () => {
    const { id } = await withPan(), path = `/orders/${id}/step`
    // The step says yes and has written nothing, or has written somebody else.
    for (const wrong of [undefined, shown('owner')]) {
      if (wrong) theirs.step.mockImplementation(wrong)
      const r = await press('editor', path, { do: 'show-pan' })
      expect([r.status, r.to, r.body]).toEqual([303, `/admin/collections/orders/${id}?said=fault`, ''])
    }
    theirs.step.mockImplementation(shown('editor'))
    const r = await press('editor', path, { do: 'show-pan' })
    expect([r.status, r.headers.get('cache-control'), r.body.includes(`<dd>${PAN}</dd>`), r.body.includes('<dd>14/03/1985</dd>')]).toEqual([200, 'no-store', true, true])
    // A line from the last time does not count for the next.
    theirs.step.mockResolvedValue({ ok: true, code: 'show-pan', order: {} as Order } satisfies Said)
    expect((await press('editor', path, { do: 'show-pan' })).to).toMatch(/said=fault$/)
  })
  it('stands nowhere else', async () => {
    const { id, piece: on } = await withPan(), html = [await view(id, 'owner'), await tab(on, 'owner'), await board('owner'), (await handleEndpoints({ config, request: new Request(`${HOUSE}/api/orders/${id}`, { headers: { authorization: `JWT ${token.owner}` } }) }).then((r) => r.text()))].join('\n')
    expect(html).not.toMatch(/ABCPT|1985-03|14\/03\/1985/)
    expect((await press('contributor', `/orders/${id}/step`, { do: 'show-pan' })).status).toBe(403)
  })
  it('that can no longer be read says so', async () => {
    const { id } = await order('Old ring', { state: 'paid', needsPan: true, panSealed: 'not what was sealed', panTail: '234K' })
    theirs.step.mockImplementation(shown('editor'))
    expect((await press('editor', `/orders/${id}/step`, { do: 'show-pan' })).body).toContain('This PAN can no longer be read')
  })
})

describe('a button on a piece', () => {
  it('is for everybody who is signed in, and what a contributor may not say about a PAN does not go on', async () => {
    const id = await piece('Free ring'), path = `/pieces/${id}/now`, client = { do: 'hold', name: 'Test Client', phone: '98000 00009', proof: 'form97' }
    expect([(await press(null, path, client)).status, (await press('contributor', path, client)).to, (await press('editor', path, client)).to]).toEqual([403, `/admin/collections/pieces/${id}/now?said=hold`, `/admin/collections/pieces/${id}/now?said=hold`])
    expect(theirs.claim.mock.calls.map((c) => [c[1], c[2], c[3], c[4].name])).toEqual([[id, 'hold', { name: 'Test Client', phone: '98000 00009' }, 'Ravi'], [id, 'hold', { name: 'Test Client', phone: '98000 00009', proof: 'form97' }, 'Meera']])
  })
  it('takes a piece off the site for the owner and for editors', async () => {
    const id = await piece('Other ring'), path = `/pieces/${id}/now`, on = async () => (await payload.findByID({ collection: 'pieces', id, depth: 0 }))._status
    expect([(await press('contributor', path, { do: 'hide' })).to, await on()]).toEqual([expect.stringMatching(/not-now$/), 'published'])
    expect([(await press('editor', path, { do: 'hide' })).to, await on(), theirs.claim.mock.calls.length]).toEqual([expect.stringMatching(/said=hide$/), 'draft', 0])
  })
  it('gives a sold piece back through the order that has it', async () => {
    const { id, piece: on } = await order('Sold ring', { state: 'sold' })
    expect([(await press('contributor', `/pieces/${on}/now`, { do: 'back-on-sale' })).to, theirs.step.mock.calls.length]).toEqual([expect.stringMatching(/not-now$/), 0])
    await press('editor', `/pieces/${on}/now`, { do: 'back-on-sale' })
    expect([theirs.step.mock.calls.map((c) => [c[1], c[2]]), theirs.claim.mock.calls.length]).toEqual([[[id, 'back-on-sale']], 0])
  })
  it('sells nothing that somebody else is buying, and nothing that is made to order', async () => {
    const { piece: on } = await order('Wanted ring', { state: 'awaiting', payBy: new Date(Date.now() + 10 * 60_000).toISOString(), holdUntil: new Date(Date.now() + 25 * 60_000).toISOString() }), made = await piece('Made ring', { availability: 'made-to-order', huid: null, promiseDays: 28 })
    expect([(await press('owner', `/pieces/${on}/now`, { do: 'sold' })).to, (await press('owner', `/pieces/${made}/now`, { do: 'sold' })).to, theirs.claim.mock.calls.length]).toEqual([expect.stringMatching(/said=buyer-paying$/), expect.stringMatching(/said=not-now$/), 0])
    expect((await press('owner', '/pieces/2000000000/now', { do: 'sold' })).status).toBe(404)
  })
  it('leads back to where it stood', async () => {
    const { id, piece: on } = await order('Held ring', { state: 'held', holdUntil: ago(5) }), from = async (who: string, where: string) => (await press(who, `/pieces/${on}/now`, { do: 'still-here', from: where })).to
    expect([await from('contributor', 'first'), await from('editor', 'order'), await from('contributor', 'order'), await from('editor', 'https://elsewhere.test')]).toEqual(['/admin', `/admin/collections/orders/${id}?said=still-here`, `/admin/collections/pieces/${on}/now?said=still-here`, `/admin/collections/pieces/${on}/now?said=still-here`])
    // Where the button stood does not go on to the step.
    expect(theirs.claim.mock.calls[0][3]).toEqual({})
    theirs.claim.mockResolvedValue({ ok: false, code: 'changed-meanwhile' } satisfies Said)
    expect(await from('contributor', 'first')).toBe(`/admin/collections/pieces/${on}/now?said=changed-meanwhile`)
  })
})

describe('the tab “Check”', () => {
  const PROOF = '/globals/selling/proof', RUN = '/globals/selling/run', said = (r: { to: string | null }) => new URL(r.to!, HOUSE).searchParams.get('said')
  const mail = vi.fn(), proven = async () => { const s = await payload.findGlobal({ slug: 'selling', depth: 0 }); return [Boolean(s.mailProvenAt), s.mailProvenFor ?? null] }
  beforeEach(() => { mail.mockReset().mockResolvedValue(undefined); vi.spyOn(payload, 'sendEmail').mockImplementation(mail) })
  const code = () => /\b(\d{6})\b/.exec(mail.mock.calls.at(-1)![0].text)![1]

  it('sends a code, and only whoever has read it there can say that mail arrives', async () => {
    vi.stubEnv('SMTP_HOST', '')
    expect(said(await press('owner', PROOF, { do: 'send' }))).toBe('no-server')
    vi.stubEnv('SMTP_HOST', 'smtp.test.invalid')
    await payload.updateGlobal({ slug: 'site-settings', data: { email: null } })
    expect(said(await press('owner', PROOF, { do: 'send' }))).toBe('no-address')
    await payload.updateGlobal({ slug: 'selling', data: { alertsTo: ['one@test.invalid', 'two@test.invalid'] }, context: { internal: true } })
    const sent = await press('editor', PROOF, { do: 'send' }), stamp = new URL(sent.to!, HOUSE).searchParams.get('stamp')!
    expect([said(sent), mail.mock.calls.map((c) => c[0].to), stamp.includes(code())]).toEqual(['sent', ['one@test.invalid', 'two@test.invalid'], false])
    const wrong = String((Number(code()) + 1) % 1_000_000).padStart(6, '0'), old = signTime(`${payload.secret}:proof:${mailServer()}:${code()}`, Date.now() - 61 * 60_000)
    for (const input of [{ code: wrong, stamp }, { code: '', stamp }, { code: code(), stamp: '' }, { code: code(), stamp: old }]) expect([input, said(await press('editor', PROOF, { do: 'confirm', ...input }))]).toEqual([input, 'no-code'])
    // Another server was entered since. What came from the one before says nothing of it.
    vi.stubEnv('SMTP_HOST', 'other.test.invalid')
    expect(said(await press('editor', PROOF, { do: 'confirm', code: code(), stamp }))).toBe('no-code')
    vi.stubEnv('SMTP_HOST', 'smtp.test.invalid')
    expect(await proven()).toEqual([false, null])
    // Typed as it stands in many mails, with a blank in the middle.
    expect([said(await press('editor', PROOF, { do: 'confirm', code: ` ${code().slice(0, 3)} ${code().slice(3)} `, stamp })), await proven()]).toEqual(['proven', [true, mailServer()]])
  })
  it('says when the mail server does not take the mail, and writes no address into the log', async () => {
    vi.stubEnv('SMTP_HOST', 'smtp.test.invalid')
    const log = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
    mail.mockRejectedValue(new Error('550 one@test.invalid is not known here'))
    expect((await press('owner', PROOF, { do: 'send' }, { json: true })).answer()).toEqual({ says: 'The mail server did not take the mail. Whoever looks after the site finds the reason in the log.' })
    expect([log.mock.calls.length, JSON.stringify(log.mock.calls)]).toEqual([1, expect.not.stringContaining('one@')])
  })
  it('runs the timer and the comparison, and keeps what came of them for the next who looks', async () => {
    theirs.tidy.mockResolvedValue({ done: { 'E-mails sent': 2, 'Orders asked about': 0 }, left: ['Orders: Razorpay does not answer.'] })
    theirs.books.mockResolvedValueOnce({ seen: 0, odd: ['Razorpay has not answered.'] }).mockResolvedValue({ seen: 14, odd: ['pay_9: ₹5,000 without an order.'] })
    const check = async () => lines(await draw(await SellingCheck({ payload, searchParams: { said: 'books' }, user: users.editor } as never)))
    expect([said(await press('editor', RUN, { do: 'tidy' })), said(await press('editor', RUN, { do: 'books', days: '999' })), theirs.books.mock.calls[0][1]]).toEqual(['tidy', 'books', 60])
    // Where nobody answered, no number of payments claims to have been counted.
    expect(await check()).toEqual(expect.arrayContaining([expect.stringMatching(/^Asked at .*, 60 days back\.$/), 'What was found', 'Razorpay has not answered.']))
    await press('editor', RUN, { do: 'books', days: 'x' })
    expect([theirs.books.mock.calls[1][1], Object.keys((await payload.kv.get(RAN)) as object).sort()]).toEqual([7, ['books', 'tidy']])
    expect(await check()).toEqual(expect.arrayContaining(['Done. What was found stands below.', expect.stringMatching(/^Run by hand at .*: E-mails sent: 2\.$/), 'Orders: Razorpay does not answer.', expect.stringMatching(/, 7 days back: 14 payments\.$/), 'pay_9: ₹5,000 without an order.']))
    expect(await draw(await SellingCheck({ payload, searchParams: {}, user: users.contributor } as never))).toContain('This is for the owner and for editors.')
  })
  it('takes the last number of an order from the owner alone', async () => {
    expect([(await press('editor', RUN, { do: 'number', number: 'W2627-0042' })).status, await payload.kv.get(KV.number)]).toEqual([403, null])
    expect([said(await press('owner', RUN, { do: 'number', number: '42' })), said(await press('owner', RUN, { do: 'number', number: ' w2627-0042 ' })), await payload.kv.get(KV.number)]).toEqual(['no-number', 'number', 'W2627-0042'])
    expect([said(await press('owner', RUN, { do: 'number', number: '' })), await payload.kv.get(KV.number)]).toEqual(['number', null])
  })
  it('opens a shop that has closed itself, and closes only the lines that belong to no order', async () => {
    await payload.kv.set(KV.pause, { at: ago(5), text: 'Razorpay makes no links.' })
    expect([(await cards('editor'))['Selling online'][0], (await press('editor', RUN, { do: 'resume', from: 'first' })).to, await payload.kv.get(KV.pause)]).toEqual(['Closed by the site itself: Razorpay makes no links.', '/admin', null])
    const { id } = await order('Alarm ring', { state: 'paid' }, [{ kind: 'alarm', what: 'wish' }]), loose = await make('order-events', { kind: 'alarm', what: 'unknown-money', at: ago(5), ids: { payment: 'pay_999', amount: 7450000 } }), dispute = await make('order-events', { kind: 'alarm', what: 'dispute', at: ago(5) })
    const wish = (await row(id)).events.find((e) => e.what === 'wish')!.id, done = async (alarm: number | string) => said(await press('editor', RUN, { do: 'done', alarm: String(alarm) }))
    expect((await cards('editor'))['Selling online'].join(' ')).toContain('₹74,500 has arrived at Razorpay (pay_999) and fits no order.')
    expect([await done(wish), await done(dispute), await done('x'), await done(''), await done(loose), await done(loose)]).toEqual(['no-line', 'no-line', 'no-line', 'no-line', 'done', 'no-line'])
    expect((await row(id)).events.find((e) => e.what === 'wish')!.doneAt ?? null).toBeNull()
    expect(said(await press('owner', RUN, { do: 'anything' }))).toBe('no-step')
    await payload.delete({ collection: 'order-events', id: dispute, overrideAccess: true })
  })
  it('stands in short on the page of the settings, without any button', async () => {
    const html = await draw(await SellingPanel({ payload } as never))
    expect([lines(html)[0], html.includes('Razorpay’s three keys are not set.'), /<(form|button)/.test(html)]).toEqual(['Online buying is closed.', true, false])
  })
})

describe('what stands on the screens', () => {
  let late: number, fresh: { id: number; piece: number }, over: { id: number; piece: number }, held: { id: number; piece: number }
  const yesterday = ago(60 * 30)
  beforeAll(async () => {
    for (const collection of ['order-events', 'orders'] as const) await payload.delete({ collection, where: { id: { exists: true } }, overrideAccess: true })
    fresh = await order('Quiet ring', { state: 'paid', handler: users.editor.id, buyerName: 'Anitha Secret', madeToOrder: false, paidAt: ago(60 * 24 * 2), knownAt: ago(60 * 24 * 2) })
    late = (await order('Late ring', { state: 'paid', handler: users.editor.id, buyerName: 'Anitha Secret', paidAt: ago(60 * 24 * 30), knownAt: ago(60 * 24 * 30), promisedFirst: ago(60 * 24 * 10), promisedBy: ago(60 * 24 * 10) })).id
    over = await order('Waiting anklet', { state: 'held', holdUntil: ago(30), buyerName: 'Rahul Secret' }, [{ kind: 'step', what: 'hold', by: users.editor.id, byWhom: 'Meera' }])
    held = await order('Star pendant', { state: 'held', placedAt: null, holdUntil: new Date(Date.now() + 40 * 3600_000).toISOString(), buyerName: 'Rahul Secret' }, [{ kind: 'step', what: 'hold', by: users.contributor.id, byWhom: 'Ravi' }])
    const told = { name: 'Anitha Secret', phone: '+91 98000 10001', text: 'The clasp does not close.', via: 'phone', state: 'new' }
    await make('complaints', { ...told, receivedAt: ago(60 * 24 * 10), copySentAt: ago(60 * 24 * 9), copySentBy: 'whatsapp', state: 'in-hand' })
    await make('complaints', told)
    await make('complaints', { ...told, receivedAt: yesterday })
  })

  it('on the first screen the most urgent order stands first, then what is held, the complaints, and whether anything can be bought', async () => {
    const all = await cards('editor')
    expect(Object.keys(all).slice(0, 4)).toEqual(['Orders', 'Held now', 'Complaints', 'Selling online'])
    expect(all.Orders.filter((l) => /ring$/.test(l)).map((l) => l.split(', ')[1])).toEqual(['Late ring', 'Quiet ring'])
    expect(all.Orders.join(' ')).toMatch(/Late since .*Write the bill and send it\. All orders$/)
    const [question, ...asked] = all['Held now']
    expect([question, asked.filter((l) => /^(It is|Sold)/.test(l)), asked.slice(-2)]).toEqual(['Is Waiting anklet still in the showcase?', ['It is here, and nobody is waiting for it', 'It is here, and nobody is waiting for it', 'Sold to this client', 'Sold to this client'], ['Star pendant', expect.stringMatching(/^for Rahul Secret until /)]])
    // First the copy that is owed today, then the one that has a day more, then the answer in three weeks.
    expect(all.Complaints.filter((l) => /by /.test(l))).toEqual([`Confirm by ${near(new Date(Date.parse(yesterday) + 48 * 3600_000), new Date())}`, expect.stringMatching(/^Confirm by \d\d:\d\d on /), expect.stringMatching(/^Settle by \d+ \w+, \d+ days left$/)])
    expect((await board('editor')).match(/<h3>Complaints[\s\S]*?<\/section>/)![0].match(/kd-urgent/g)).toHaveLength(1)
    expect(all['Selling online'][0]).toMatch(/^Razorpay’s three keys are not set\. .* \d+ more things are missing\.$/)
  })
  it('asks about labour that looks like a slip, of every piece on the site that is not sold, and says nothing where there is none', async () => {
    expect(Object.keys(await cards('editor'))).not.toContain('Labour to look at')
    await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 11000, rate18: 9005, rate24: 12010, rateDate: new Date().toISOString(), automatic: true } as never, context: { internal: true } })
    for (const [name, x] of [['Odd ring', { labour: 140, labourBy: 'percent' }], ['Dear ring', { labour: 11200, labourBy: 'gram', sellingMode: 'enquire' }], ['Usual ring', { labour: 14, labourBy: 'percent' }]] as const) await piece(name, x)
    // The quiet ring is paid for: nobody sees its price any more.
    await payload.update({ collection: 'pieces', id: fresh.piece, data: { labour: 140, labourBy: 'percent' } })
    const card = (await cards('editor'))['Labour to look at']
    expect(card).toEqual(expect.arrayContaining(['Dear ring', 'Labour is ₹11,200 for each gram, and a gram of this gold costs ₹9,005 today. Is that right?', 'Odd ring', 'Labour is 140 per cent of the gold. Is that right?']))
    expect(card).toHaveLength(5)
  })
  it('a contributor is asked for the piece in the showcase, and sees no order, no complaint and no name', async () => {
    const html = await board('contributor'), all = await cards('contributor')
    expect([html.includes('Is Waiting anklet still in the showcase?'), html.includes('Star pendant'), /Secret|W2627|\/admin\/collections\/(orders|complaints)|globals\/selling"/.test(html), Object.keys(all).some((k) => ['Orders', 'Complaints', 'Selling online'].includes(k))]).toEqual([true, false, false, false])
  })
  it('the tab of a piece names the client to staff only, and gives his link also to whoever has made the hold', async () => {
    const link = (html: string) => html.includes('Copy the link for the client'), state = (html: string) => lines(html)[0]
    const [e, c, other] = [await tab(held.piece, 'editor'), await tab(held.piece, 'contributor'), await tab(over.piece, 'contributor')]
    expect([state(e), link(e), state(c), link(c), state(other), link(other)]).toEqual([expect.stringMatching(/^Held for Rahul Secret until /), true, expect.stringMatching(/^Held for a client until /), true, expect.stringMatching(/^Held for a client until /), false])
    expect([c, other].map((html) => /Secret|collections\/orders/.test(html))).toEqual([false, false])
    expect([buttons(e), buttons(c), buttons(other), buttons(await tab(over.piece, 'editor'))]).toEqual([
      ['Copy the link for the client', 'Sold to this client', '24 hours more', 'End the hold'], ['Copy the link for the client', 'Sold to this client'],
      ['It is here, and nobody is waiting for it', 'Sold to this client'], ['Copy the link for the client', 'It is here, and nobody is waiting for it', 'Sold to this client', '24 hours more', 'End the hold'],
    ])
  })
  it('the tab of a piece says whether it is free, what it lacks, and who is buying it', async () => {
    const free = await piece('Empty ring', { huid: null }), buying = await order('Bought ring', { state: 'awaiting', payBy: new Date(Date.now() + 10 * 60_000).toISOString(), holdUntil: new Date(Date.now() + 25 * 60_000).toISOString() })
    const html = await tab(free, 'editor'), made = await tab(await piece('Order ring', { availability: 'made-to-order', huid: null, promiseDays: 28 }), 'editor')
    expect([lines(html).slice(0, 4), buttons(html), buttons(await tab(free, 'contributor')), buttons(await tab(free, 'editor', {}, false))]).toEqual([
      ['Free.', 'Cannot be bought online: online buying is closed.', 'Before it can be bought online:', expect.stringContaining('HUID')], ['Sold in the boutique', 'Hold for a client', 'Take it off the site'], ['Sold in the boutique', 'Hold for a client'], ['Sold in the boutique', 'Hold for a client'],
    ])
    expect([lines(made)[0], buttons(made).filter((b) => b !== 'Take it off the site')]).toEqual(['Made to order.', []])
    expect([lines(await tab(buying.piece, 'contributor')), buttons(await tab(buying.piece, 'owner'))]).toEqual([[expect.stringMatching(/^Somebody is buying it online and can pay until \d\d:\d\d(?: on \d+ \w+)?\.$/), 'Take no money for it before then.', 'Nothing can be pressed here while somebody is buying it.'], []])
  })
  it('the list and the side column say the same in a few words', async () => {
    const side = lines(await draw(PieceNow({ data: { availability: 'available' }, id: held.piece } as never)))
    expect([side, lines(await draw(PieceNowCell({ rowData: { id: held.piece, availability: 'available' } } as never))), PieceNow({ data: {} } as never), PieceNowCell({})]).toEqual([[expect.stringMatching(/^Held for a client until .*$/), 'Sold or held'], [expect.stringMatching(/^Held for a client until /)], null, null])
    expect([lines(await draw(OrderNeedsCell({ payload, rowData: { id: late } } as never))), lines(await draw(OrderNeedsCell({ payload, rowData: { id: held.id } } as never))), OrderNeedsCell({})]).toEqual([[expect.stringMatching(/^Late since /)], [expect.stringMatching(/^Held for the client until /)], null])
  })
  it('a sale whose papers were deleted after their time still says that the piece is sold', async () => {
    const p = await piece('Old ring'), id = await make('orders', { mode: 'live', state: 'sold', reference: newReference(), token: newToken(), title: 'Old ring', piece: p, madeToOrder: false, holdsPiece: lockKey('live', p), pieceCopy: { id: p, slug: 'old-ring', name: 'Old ring', days: 0, stones: [], hallmark: 'huid' } }), html = await tab(p, 'editor')
    // Nobody is named there, so no part of the screen is called after anybody.
    expect([lines(html).slice(0, 2), buttons(html), lines(await view(id, 'editor')).slice(1, 7)]).toEqual([['Sold in the boutique.', 'Open the sale'], ['Back on sale'], ['Old ring', 'Sold in the boutique', 'What to do now', 'Nothing to do.', 'Other steps', 'Back on sale']])
  })
  it('the screen of an order begins with what to do now, and has a button for whatever is possible', async () => {
    const html = await view(fresh.id, 'editor'), read = lines(html), { order: o } = await row(fresh.id)
    expect(read.slice(0, 9)).toEqual([`Order ${o.number}`, expect.stringContaining('Quiet ring'), 'Paid', expect.stringMatching(/^Promised by /), 'Anitha Secret, +91 98000 00009', 'Meera looks after it', expect.stringMatching(/^Reference until it was paid: /), 'What to do now', 'Write the bill and send it.'])
    expect(buttons(html)).toEqual(['I am packing this', 'For the bill', 'Copy all of it', 'For the courier', 'Copy the address', 'The buyer', 'Payment', 'Ask Razorpay now', 'Other steps', 'The piece is with me, I take this order', 'Ask for the PAN again', 'The courier has the parcel', 'A later date', 'Correct the details', 'Cancel this order', 'Cancel it, as the buyer asked', 'Send the link again', 'Add a note', 'Copy the link for the buyer', 'What happened'])
    // Whatever tells the buyer something, or sends goods or money, needs a second tap: its button stands in a closed part.
    let atOnce = html
    while (atOnce.includes('<details')) atOnce = atOnce.replace(/<details(?:(?!<details)[^])*?<\/details>/g, '')
    expect(buttons(atOnce)).toEqual([])
    // Nobody is brought here who looks after texts. If he is, he finds nothing.
    expect(await view(fresh.id, 'contributor')).toBe('')
  })
  it('two orders of one person within a week that pass the limit together ask for the PAN, as long as it can be asked for', async () => {
    const twin = { state: 'paid', handler: users.editor.id, buyerEmail: 'twin@screens.invalid', amount: 15000000, paidAmount: 15000000 } as const, one = await order('Twin ring', twin), two = await order('Twin chain', twin)
    const says = async ({ id }: { id: number }) => { const html = await view(id, 'editor'), all = lines(html); return [all[all.indexOf('What to do now') + 1], all.some((l) => l.startsWith('Together these orders come to ₹3,00,000, more than ₹2,00,000.')), buttons(html).includes('Ask for the PAN again')] }
    const now = (id: number, data: Partial<Order>) => payload.db.updateOne({ collection: 'orders', id, data } as never), first = 'This buyer has more orders from the same 7 days, together ₹3,00,000. The law then asks for the PAN, as for one order. They stand below, under The buyer.'
    expect([await says(one), await says(two)]).toEqual([[first, true, true], [first, true, true]])
    // What has been handed over can no longer wait for it, and an order that has ended is no sale.
    await now(two.id, { state: 'delivered', deliveredAt: ago(60) })
    expect(await says(two)).toEqual([expect.not.stringContaining('more orders'), true, false])
    await now(two.id, { state: 'cancelled', closedAt: ago(10) })
    expect([await says(one), await says(two)]).toEqual([[expect.not.stringContaining('more orders'), false, true], [expect.not.stringContaining('more orders'), false, false]])
  })
  it('money that has gone back asks for what still makes sense where the piece is', async () => {
    const all = { refundSeen: 24610000, refunded: 24610000 } as const, lost = { ...all, dispute: 'lost' } as const, part = { refundSeen: 100000, refunded: 100000 } as const, away = { state: 'delivered', deliveredAt: ago(9 * 24 * 60), proofAt: ago(9 * 24 * 60) } as const, here = { ...away, repairSince: ago(60) }
    const now = async (x: Partial<Order>) => { const { id } = await order('Disputed ring', { state: 'paid', handler: users.editor.id, ...x }, [{ kind: 'alarm', what: 'money-back', ids: { amount: x.refundSeen! } }]), html = await view(id, 'editor'), top = html.slice(html.indexOf('<section class="ko-now"'), html.indexOf('</section>')); return [buttons(top), buttons(html).filter((b) => /^(It was only a part|This is settled)$/.test(b)).length] }
    // An order without its money cannot go on, so nothing says that it could, as long as the piece is in the house.
    expect([await now(lost), await now({ ...lost, state: 'sent', sentAt: ago(60), delivery: 'collect', addressLine: null }), await now({ ...lost, ...here }), await now(all)]).toEqual([[['Cancel this order'], 0], [['Cancel this order'], 0], [['Take the piece back'], 0], [['Cancel this order'], 0]])
    expect([await now({ ...lost, ...away }), await now({ ...part, ...away }), await now(part), await now({ ...part, ...here })]).toEqual([[['This is settled', 'Take the piece back'], 1], [['It was only a part', 'Take the piece back'], 1], [['Cancel this order', 'It was only a part'], 1], [['Take the piece back', 'It was only a part'], 1]])
  })
  it('a buyer who no longer wants his piece is not told that the house has to cancel, and what a line names stands beneath it', async () => {
    const at = async (x: Partial<Order>, ...events: NewEvent[]) => { const html = await view((await order('Unwanted ring', { state: 'paid', handler: users.editor.id, ...x }, events)).id, 'editor'); return [...html.slice(html.indexOf('<section class="ko-now"'), html.indexOf('</section>')).split('<li ').slice(1).map((li) => buttons(li)), buttons(html).filter((b) => b.startsWith('Cancel')).length] }
    const away = { state: 'sent', sentAt: ago(24 * 60), billNumber: 'K 17' } as const, unwanted = { returnAskedAt: ago(30), returnWhy: 'mind' } as const, back = { billNumber: 'K 17' }, wish = 'Cancel it, as the buyer asked', step = (what: string): NewEvent => ({ kind: 'step', what }), rings = (what: string): NewEvent => ({ kind: 'alarm', what })
    expect(await at({ packingAt: ago(60) }, rings('cancel-wish'))).toEqual([[wish, 'Done'], 2])
    expect(await at({ ...away, ...unwanted }, rings('return'))).toEqual([['Take the piece back', 'The buyer keeps it after all', 'Done'], ['Delivered', 'The parcel has come back'], 0])
    expect(await at({ ...back, ...unwanted }, step('came-back'), rings('return'))).toEqual([[wish, 'Done'], 2])
    expect(await at(back, step('came-back'))).toEqual([['I am packing this', wish], 2])
    expect(await at({ refundSeen: 100000 }, { kind: 'alarm', what: 'money-back', ids: { amount: 100000 } })).toEqual([['Cancel this order', 'It was only a part'], 2])
  })
  it('puts each button under its own line, also when a line is left out', async () => {
    const second = { payment: 'pay_2', amount: 24610000 }, { id } = await order('Ring paid twice', { state: 'paid', handler: users.editor.id }, [{ kind: 'alarm', what: 'dispute', ids: { ...second, status: 'open' } }, { kind: 'alarm', what: 'two-payments', ids: second }, { kind: 'alarm', what: 'wish' }])
    const html = await view(id, 'editor'), top = html.slice(html.indexOf('<section class="ko-now"'), html.indexOf('</section>'))
    expect(top.split('<li ').slice(1, 3).map((li) => [lines(`<li ${li}`)[0].split('.')[0], buttons(li), li.includes('>Open Razorpay<')])).toEqual([['The buyer’s bank questions the second payment, pay_2', [], true], ['Answer the buyer before sending', ['Done'], false]])
  })
  it('says how much has to go back, and only when the piece is here and nobody else gives it back', async () => {
    const back = async (x: Partial<Order> = {}) => { const { id } = await order('Ring that came back', { state: 'cancelled', closedAt: ago(60), pieceHereAt: ago(30), refundDue: 24610000, paymentId: 'pay_1', ...x }); return lines((await view(id, 'editor')).match(/<section class="ko-money">[^]*?<\/section>/)?.[0] ?? '')[1]?.replace(/(pay_|W2627-)\d+/, '$1…') ?? null }
    const refund = (what: string) => `Open Razorpay, Transactions, Payments, pay_…, and refund ${what} at normal speed. The money comes from the balance at Razorpay. Add to it first if it is too low.`, whole = 24610000, part = 10000000
    expect([await back(), await back({ refundSeen: part }), await back({ dispute: 'lost', refundSeen: part })]).toEqual([refund('₹2,46,100 in full,'), refund('the rest, ₹1,46,100,'), refund('the rest, ₹1,46,100,')])
    expect(await back({ byTransfer: true })).toBe('Pay ₹2,46,100 to the account the money came from, never to another one. Then the owner presses “Paid back another way”. Then make a refund voucher that names the receipt voucher W2627-….')
    // It may be on its way to the buyer, the bank may take it, or it has gone already.
    for (const x of [{ pieceHereAt: null }, { refundSeen: whole }, { dispute: 'open' }, { dispute: 'lost' }, { dispute: 'lost', refundSeen: whole }] as Partial<Order>[]) expect(await back(x), JSON.stringify(x)).toBeNull()
  })
  it('marks what comes next, and nothing where several answers are possible', async () => {
    const next = async (x: Partial<Order>, events: NewEvent[] = []) => (await view((await order('Marked ring', { handler: users.editor.id, ...x }, events)).id, 'editor')).match(/<details class="ko-step ko-first"><summary>([^<]+)/g)?.map((m) => m.split('>').at(-1)) ?? []
    const away = { state: 'sent', sentAt: ago(24 * 60) } as const, late = { state: 'paid', promisedFirst: ago(24 * 60), promisedBy: ago(24 * 60) } as const
    expect([await next(away), await next(late), await next({ state: 'paid' })]).toEqual([['Delivered'], ['I am packing this'], ['I am packing this']])
    // Its money is gone and the parcel has to be stopped. That it was delivered is not what anybody should wait for.
    expect([await next({ ...away, dispute: 'lost', refundSeen: 24610000 }, [{ kind: 'alarm', what: 'money-back' }]), await next({ state: 'delivered', deliveredAt: ago(60), returnAskedAt: ago(30), returnWhy: 'fault' }, [{ kind: 'alarm', what: 'return' }])]).toEqual([[], []])
    // Sent once more, or cancelled: that is known when somebody has called the buyer.
    expect(await next({ state: 'paid', billNumber: 'K 17' }, [{ kind: 'step', what: 'came-back' }])).toEqual([])
  })
  it('a hold speaks of the client, and of the hold', async () => {
    const html = await view(held.id, 'editor')
    expect([buttons(html).filter((b) => b.startsWith('Copy the link')), lines(html).filter((l) => /the buyer/i.test(l))]).toEqual([['Copy the link for the client'], []])
  })
  it('the screen of an order does not repeat what an address claims', async () => {
    const top = async (said: string) => lines(await view(fresh.id, 'editor', { said }))[0], { number } = (await row(fresh.id)).order
    expect([await top('pack'), await top('We have refunded you'), await top('constructor'), await top('place')]).toEqual(['Noted. From now on the buyer can only ask to cancel.', `Order ${number}`, `Order ${number}`, `Order ${number}`])
  })
})
