import { inspect } from 'node:util'
import { NextRequest } from 'next/server'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Answer } from '@/components/admin/Answer'
import { Dashboard } from '@/components/admin/Dashboard'
import { Day } from '@/components/admin/NotUsed'
import { signTime } from '@/lib/enquiry'
import { forget, health } from '@/lib/health'
import { keepHouse } from '@/lib/housekeeping'
import { dayInWords, indiaDate } from '@/lib/india'
import config from '@/payload.config'
import type { Enquiry } from '@/payload-types'

/** What staff may write beside a request: the right name and number, and that it is not used any more. Everybody named here is made up. */
const later: (() => unknown)[] = []
/** What stands in the form of the admin at this moment. While nothing does, what was saved counts. */
const form: Record<string, unknown> = {}
// The library the admin is made of brings stylesheets, which only a browser reads.
vi.mock('@payloadcms/ui', () => ({
  useField: ({ path }: { path: string }) => ({ value: form[path], setValue: () => undefined }),
  useFormFields: (pick: (state: [Record<string, { value: unknown }>]) => unknown) => pick([Object.fromEntries(Object.entries(form).map(([box, value]) => [box, { value }]))]),
  DateTimeField: () => 'a box for the day',
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { later.push(work) } }))
const { POST } = await import('@/app/(frontend)/enquire/route')

const DAY = 86_400_000, HOUR = 3600_000
let payload: Payload, line = 0
const token: Record<string, string> = {}
const mail = vi.fn(async (m: { to: string; subject: string; text: string }) => void m)
const ask = async (method: string, path: string, who?: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `JWT ${token[who]}` } : {}) }, body: data ? JSON.stringify(data) : undefined }) })
  const json = (await r.json()) as { token: string; message?: string; doc?: Enquiry; docs?: Enquiry[]; sentTo?: string; errors?: { message: string; data?: { errors?: { message: string; path: string }[] } }[] }
  return { status: r.status, json, says: (json.errors ?? []).flatMap((e) => e.data?.errors ?? [e]).map((e) => e.message).join(' ') }
}
const make = async (data: Partial<Enquiry> = {}) => (await payload.create({ collection: 'enquiries', data: { name: 'Anita Test', phone: '+919000000001', message: 'A ring for my sister.', status: 'new', mail: 'sent', mailedTo: 'kochi@house.test', ...data } as never })) as Enquiry
const now = (id: number) => payload.findByID({ collection: 'enquiries', id, depth: 0, disableErrors: true }) as Promise<Enquiry | null>
/** What an editor changes on the page of a request. */
const edit = (id: number, data: Record<string, unknown>, who = 'editor') => ask('PATCH', `/enquiries/${id}`, who, data)
/** The day as the calendar of the admin sends it. */
const day = (days: number) => `${indiaDate(new Date(Date.now() + days * DAY))}T12:00:00.000Z`
const firstScreen = async (role = 'editor') => renderToStaticMarkup(await Dashboard({ payload, user: { role } as never })).replace(/<!-- -->/g, '')
const page = (data: Partial<Enquiry>) => renderToStaticMarkup(Answer({ data })).replace(/<!-- -->/g, '')
const links = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])
const inWords = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const send = async (fields: Record<string, unknown> = {}) => (await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-for': `10.0.0.${++line}` },
  body: JSON.stringify({ name: 'Anita Test', phone: '90000 00001', message: 'A ring for my sister.', t: signTime(process.env.PAYLOAD_SECRET!, Date.now() - 60_000), ...fields }) }))).status
const settle = async () => { while (later.length) await Promise.all(later.splice(0).map((work) => work())) }
type Job = { id: number; waitUntil?: string | null; input?: { enquiry?: number } }
const jobs = async () => (await payload.find({ collection: 'payload-jobs' as never, sort: 'createdAt', limit: 100, depth: 0 })).docs as unknown as Job[]
const timedCall = async () => {
  for (const j of await jobs()) if (j.waitUntil) await payload.update({ collection: 'payload-jobs' as never, id: j.id, data: { waitUntil: new Date(Date.now() - 1000).toISOString() } as never })
  await payload.jobs.run({ silent: true })
}
const recorded = async (id: number) => (await payload.find({ collection: 'audit-log', where: { and: [{ area: { equals: 'enquiries' } }, { document: { equals: String(id) } }] }, sort: 'id', pagination: false })).docs.map((l) => `${l.userEmail}: ${l.action}`)

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'] as const) {
    const account = { email: `${role}@test.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, role } })
    token[role] = (await ask('POST', '/users/login', undefined, account)).json.token
  }
  await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@house.test' } as never })
}, 120_000)
beforeEach(async () => {
  vi.stubEnv('SMTP_HOST', 'mail.test'); vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
  mail.mockReset().mockResolvedValue(undefined)
  vi.spyOn(payload, 'sendEmail').mockImplementation((m) => mail(m as never))
  vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
  later.length = 0; forget()
  for (const collection of ['enquiries', 'payload-jobs'] as const) await payload.delete({ collection: collection as 'enquiries', where: { id: { exists: true } } })
})
afterEach(() => { for (const box of Object.keys(form)) delete form[box]; vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs() })
afterAll(async () => { await payload.db.destroy?.() })

describe('the right name and the right number', () => {
  it('stand beside what was sent, which stays as it was', async () => {
    const { id } = await make()
    const { json } = await edit(id, { name: 'Changed', phone: '1', rightName: '  Anitha   Test ', rightPhone: '098470-55670' })
    expect(json.doc).toMatchObject({ name: 'Anita Test', phone: '+919000000001', rightName: 'Anitha Test', rightPhone: '+919847055670' })
    // Whoever answers reaches the right one, and staff see the right name first.
    expect(links(page((await now(id))!))).toEqual(['tel:+919847055670', 'https://wa.me/919847055670'])
    expect(page((await now(id))!)).toContain('Call +91 98470 55670')
    expect(await firstScreen()).toContain('Anitha Test')
    expect(await firstScreen()).not.toContain('Anita Test')
  })
  it('count at once in the open page, which is not made anew when it is saved', async () => {
    const { id } = await make(), saved = (await now(id))!
    Object.assign(form, { rightName: 'Anitha Test', rightPhone: '098470-55670' })
    expect(links(page(saved))).toEqual(['tel:+919847055670', 'https://wa.me/919847055670'])
    expect(inWords(page(saved))).toMatch(/^The right name is Anitha Test\. Call \+91 98470 55670 WhatsApp/)
    // Half of it typed is no number yet, and an empty box means that the one that was sent is right.
    for (const typed of ['098470-55', '', null]) { form.rightPhone = typed; expect(links(page({ ...saved, rightPhone: '+919847055670' }))[0], String(typed)).toBe('tel:+919000000001') }
  })
  it('a number that cannot be dialled is not taken, and an empty box takes the right one away again', async () => {
    const { id } = await make({ rightPhone: '+919847055670' })
    for (const wrong of ['98470 5567', '98470 55670, 98470 55671', 'ask her sister']) expect(await edit(id, { rightPhone: wrong }), wrong).toMatchObject({ status: 400, says: expect.stringContaining('Write one number with its country code') })
    expect((await now(id))!.rightPhone).toBe('+919847055670')
    expect((await edit(id, { rightPhone: '', rightName: '' })).status).toBe(200)
    expect(page((await now(id))!)).toContain('tel:+919000000001')
  })
  it('a mail that goes out later says both', async () => {
    const { id } = await make({ mail: 'given-up', mailedTo: null, rightName: 'Anitha Test', rightPhone: '+919847055670', context: 'Consultation request' })
    expect((await ask('POST', `/enquiries/${id}/mail`, 'editor')).status).toBe(200)
    expect(mail.mock.calls[0][0].subject).toBe('Consultation request: Anitha Test')
    expect(mail.mock.calls[0][0].text).toMatch(/^Name: Anitha Test \(sent as: Anita Test\)\nPhone: \+91 98470 55670 \(sent as: \+91 90000 00001\)\n/)
  })
  it('are for the owner and editors alone', async () => {
    const { id } = await make()
    for (const who of [undefined, 'contributor']) expect((await ask('PATCH', `/enquiries/${id}`, who, { rightName: 'Else', doNotUse: true })).status, String(who)).toBe(403)
    expect(await now(id)).toMatchObject({ rightName: null, doNotUse: null })
    expect((await edit(id, { rightName: 'Anitha Test' }, 'owner')).status).toBe(200)
  })
})

describe('a request that is not used any more', () => {
  const HOURS_AGO = new Date(Date.now() - 5 * HOUR).toISOString()
  it.each(['waiting', 'failed', 'given-up', 'many', 'off', 'doubtful', 'sent', null] as const)('asks nobody for a reply, whatever became of its mail (%s), and does again when the tick is gone', async (state) => {
    const { id } = await make({ mail: state, mailedTo: null, createdAt: HOURS_AGO })
    const asked = async () => ({ screen: inWords((await firstScreen()).split('<section').find((c) => c.includes('New enquiries'))!), stuck: (forget(), await health()).mail })
    const before = await asked()
    // Each of them is counted somewhere as long as it is in use.
    expect(before.screen).toMatch(/New enquiries 1|1 more may not be from a person|1 did not go out by mail/)
    expect((await edit(id, { doNotUse: true })).status).toBe(200)
    expect(await asked()).toEqual({ screen: expect.stringMatching(/^class="kd-card"> New enquiries 0 Nothing waiting for a reply\. All enquiries/), stuck: 'ok' })
    expect((await edit(id, { doNotUse: false })).status).toBe(200)
    // A mail that was stopped by the tick is not tried again by itself, so nobody outside the admin is told that one is late.
    expect(await asked()).toEqual({ screen: before.screen, stuck: ['waiting', 'failed'].includes(state ?? '') ? 'ok' : before.stuck })
  })
  it('its mail is not sent, neither by the queue nor by hand, and the page says so', async () => {
    mail.mockRejectedValue(Object.assign(new Error('refused'), { code: 'EAUTH' }))
    await send(); await settle()
    const [{ id }] = (await payload.find({ collection: 'enquiries', depth: 0 })).docs
    expect((await now(id))!.mail).toBe('failed')
    expect((await edit(id, { doNotUse: true })).json.doc!.mail).toBe('marked')
    mail.mockReset().mockResolvedValue(undefined)
    await timedCall()
    expect(await ask('POST', `/enquiries/${id}/mail`, 'editor')).toMatchObject({ status: 409, says: expect.stringContaining('not used any more') })
    expect(mail).not.toHaveBeenCalled()
    expect(await jobs()).toEqual([])
    expect((await now(id))!.mail).toBe('marked')
    // The tick was a mistake: the house can send the mail itself.
    await edit(id, { doNotUse: false })
    expect(await firstScreen()).toMatch(/1 did not go out by mail/)
    expect(page((await now(id))!)).toContain('Send the mail now')
    expect((await ask('POST', `/enquiries/${id}/mail`, 'editor')).json.sentTo).toBe('house@house.test')
  })
  it('a mail that is just being refused does not come back as one that is still tried', async () => {
    const { id } = await make({ mail: 'waiting', mailedTo: null })
    await payload.jobs.queue({ task: 'mail-enquiry', input: { enquiry: id } })
    mail.mockImplementation(async () => { await edit(id, { doNotUse: true }); throw new Error('refused') })
    await payload.jobs.run({ silent: true })
    expect((await now(id))!.mail).toBe('marked')
  })
  it.each(['the mail', 'the tick', 'the tick for several'])('neither the mail of that very moment nor the tick puts back what the other has written: %s is about to be written down', async (first) => {
    const { id } = await make({ mail: 'waiting', mailedTo: null })
    await payload.jobs.queue({ task: 'mail-enquiry', input: { enquiry: id } })
    const send = () => payload.jobs.run({ silent: true }), tick = () => (first === 'the tick for several' ? ask('PATCH', `/enquiries?where[id][in]=${id}`, 'editor', { doNotUse: true }) : edit(id, { doNotUse: true }))
    const real = payload.db.updateOne.bind(payload.db)
    let other: Promise<unknown> | undefined
    // The request has been read, and the other one comes before it is written.
    vi.spyOn(payload.db, 'updateOne').mockImplementation(async (args) => {
      if (args.collection === 'enquiries' && !other) { other = first === 'the mail' ? tick() : send(); await Promise.race([other, new Promise((r) => { setTimeout(r, 1500) })]) }
      return real(args)
    })
    await (first === 'the mail' ? send() : tick())
    await other
    expect(mail).toHaveBeenCalledTimes(1)
    expect(await now(id)).toMatchObject({ doNotUse: true, mail: 'sent', mailedTo: 'house@house.test' })
  })
  it('nobody who may not change a request waits while it is being saved: that it takes longer would say that it is there', async () => {
    const { id } = await make(), client = await payload.db.pool.connect(), waits = new Promise((r) => { setTimeout(() => r({ status: 'waits' }), 3000) })
    await client.query('BEGIN'); await client.query('SELECT 1 FROM enquiries WHERE id = $1 FOR UPDATE', [id])
    try {
      for (const who of ['contributor', undefined]) for (const path of [`/enquiries/${id}`, `/enquiries?where[id][equals]=${id}`]) expect((await Promise.race([ask('PATCH', path, who, { notes: 'x' }), waits])) as { status: number }).toMatchObject({ status: 403 })
    } finally { await client.query('ROLLBACK'); client.release() }
    expect((await edit(id, { notes: 'x' })).status).toBe(200)
  })
  it('is not among those that wait when very many come at once', async () => {
    for (const n of [1, 2]) await make({ name: `Held ${n}`, mail: 'many', mailedTo: null })
    await make({ name: 'Marked', mail: 'many', mailedTo: null, doNotUse: true })
    await payload.jobs.queue({ task: 'mail-held-back', input: {} }); await payload.jobs.run({ silent: true })
    expect(mail.mock.calls[0][0].text).toContain('2 of them wait for an answer')
  })
  it('does not swallow the same request when it is sent once more', async () => {
    await send(); await settle()
    const [{ id }] = (await payload.find({ collection: 'enquiries', depth: 0 })).docs
    await send(); await settle()
    expect((await payload.count({ collection: 'enquiries' })).totalDocs).toBe(1)
    await edit(id, { doNotUse: true })
    expect(await send()).toBe(200)
    expect((await payload.count({ collection: 'enquiries' })).totalDocs).toBe(2)
  })
  it('says on its page that it is not used, when it goes, and what the site cannot take back', async () => {
    const said = async (data: Partial<Enquiry>) => { const { id } = await make({ doNotUse: true, ...data }); return page((await now(id))!) }
    const sent = await said({ goesOn: day(9) })
    expect(sent).not.toMatch(/tel:|wa\.me|mailto:|<button/)
    expect(inWords(sent)).toContain(`Since ${dayInWords(new Date().toISOString())} nobody is asked to reply to it, and no mail goes out about it. It is deleted for good in the early hours of ${dayInWords(day(9))}.`)
    expect(inWords(sent)).toMatch(/A mail about it went to kochi@house\.test\. The site cannot take that back\. Delete it in that mailbox by hand, also under Sent and in the bin\./)
    // The night of today is over.
    expect(inWords(await said({ goesOn: day(0) }))).toContain('It is deleted for good in the coming night.')
    const quiet = inWords(await said({ mail: 'failed', mailedTo: null }))
    expect(quiet).toContain('No day is set, so it stays.')
    expect(quiet).not.toMatch(/mailbox/)
  })
})

it('a page that was opened before takes back neither the tick nor the day, the name or the number, also when the same person has just saved them elsewhere', async () => {
  const { id } = await make()
  await payload.db.pool.query(`UPDATE enquiries SET updated_at = now() - interval '1 minute' WHERE id = $1`, [id])
  const { updatedAt } = (await now(id))!, kept = { doNotUse: true, goesOn: day(9), rightName: 'Anitha Test', rightPhone: '+919847055670' }
  expect((await edit(id, kept)).status).toBe(200)
  for (const back of [{ doNotUse: false }, { goesOn: day(5) }, { goesOn: null }, { rightName: '' }, { rightPhone: null }])
    expect(await edit(id, { ...kept, ...back, notes: 'Else.', updatedAt }), JSON.stringify(back)).toMatchObject({ status: 409, says: expect.stringMatching(/^You changed this on .* on another screen, after it was opened here\. Nothing was saved from this screen\./) })
  expect(await now(id)).toMatchObject({ ...kept, notes: null })
  // The answer to a save may be lost on its way. The same page is then sent once more, and that puts nobody off.
  expect((await edit(id, { ...kept, notes: 'Called on Monday.', updatedAt })).status).toBe(200)
  expect((await edit(id, { doNotUse: false, updatedAt: (await now(id))!.updatedAt })).status).toBe(200)
})

describe('the day on which it goes', () => {
  const night = async (days = 0) => { await keepHouse(payload, new Date(Date.parse(`${indiaDate(new Date())}T00:10:00+05:30`) + days * DAY)) }
  it('is today or later, and stands only beside the tick', async () => {
    const { id } = await make()
    expect(await edit(id, { doNotUse: true, goesOn: day(-1) })).toMatchObject({ status: 400, says: 'This day has passed. Choose a later one.' })
    expect((await now(id))!.doNotUse).toBeFalsy()
    expect(await edit(id, { goesOn: day(3) })).toMatchObject({ status: 400, says: 'A day counts only together with the tick “Do not use this any more”. Choose both boxes.' })
    expect((await now(id))!.goesOn ?? null).toBeNull()
    // Without the tick its box is not there, so a day that was typed before stands in nobody's way.
    expect((await edit(id, { doNotUse: false, goesOn: day(-1) })).status).toBe(200)
    const { json } = await edit(id, { doNotUse: true, goesOn: day(3) })
    expect(json.doc).toMatchObject({ goesOn: day(3), markedOn: expect.stringMatching(new RegExp(`^${new Date().toISOString().slice(0, 10)}`)) })
    expect((await edit(id, { doNotUse: false })).json.doc).toMatchObject({ goesOn: null, markedOn: null })
  })
  it('has its box while the tick is set, and where the day alone is changed for several at once', () => {
    const box = () => renderToStaticMarkup(createElement(Day, {} as never))
    form.goesOn = null; expect(box()).toBe('a box for the day')
    form.doNotUse = false; expect(box()).toBe('')
    form.doNotUse = true; expect(box()).toBe('a box for the day')
  })
  it('can be given to several at once, and is refused by name where the tick is missing', async () => {
    const marked = [await make({ doNotUse: true }), await make({ doNotUse: true })], used = await make({ name: 'Used Test' })
    const several = (requests: Enquiry[], data: Record<string, unknown>) => ask('PATCH', `/enquiries?${requests.map(({ id }, i) => `where[id][in][${i}]=${id}`).join('&')}`, 'editor', data)
    const days = () => Promise.all([...marked, used].map(async ({ id }) => (await now(id))!.goesOn ?? null))
    expect((await several(marked, { goesOn: day(3) })).status).toBe(200)
    expect(await days()).toEqual([day(3), day(3), null])
    const kept = await several([...marked, used], { goesOn: day(4) })
    expect(kept.status).toBe(400)
    expect(kept.json.message).toBe('Unable to update 1 out of 3 Enquiries.\n“Used Test”: A day counts only together with the tick “Do not use this any more”. Choose both boxes.')
    expect(await days()).toEqual([day(4), day(4), null])
    expect((await several([...marked, used], { doNotUse: true, goesOn: day(5) })).status).toBe(200)
    expect(await days()).toEqual([day(5), day(5), day(5)])
    expect((await several(marked, { goesOn: null })).status).toBe(200)
    expect((await several([...marked, used], { doNotUse: false, goesOn: day(6) })).status).toBe(200)
    expect(await days()).toEqual([null, null, null])
  })
  it('staff do not say themselves since when, and a day that has come does not stand in the way of a note', async () => {
    const { id } = await make({ doNotUse: true })
    await payload.db.updateOne({ collection: 'enquiries', id, data: { markedOn: '2026-01-02T10:00:00.000Z', goesOn: day(-2) } as never })
    const { json } = await edit(id, { notes: 'Called on Monday.', markedOn: '2020-01-01T00:00:00.000Z' })
    expect(json.doc).toMatchObject({ notes: 'Called on Monday.', markedOn: '2026-01-02T10:00:00.000Z', goesOn: day(-2) })
  })
  it('when it comes the night deletes the request for good, with what hangs on it, and no other', async () => {
    const goes = await make({ doNotUse: true, goesOn: day(2) }), stays = await make({ doNotUse: true }), used = await make()
    // A day that stands there without the tick, however it came, deletes nothing.
    await payload.db.updateOne({ collection: 'enquiries', id: used.id, data: { goesOn: day(1) } as never })
    for (const { id } of [goes, stays]) await payload.create({ collection: 'payload-jobs' as never, data: { taskSlug: 'mail-enquiry', input: { enquiry: id }, hasError: true, waitUntil: null } as never })
    await payload.db.create({ collection: 'payload-preferences', data: { key: `collection-enquiries-${goes.id}`, user: { relationTo: 'users', value: 1 }, value: { fields: {} } } })
    await payload.db.create({ collection: 'payload-locked-documents', data: { document: { relationTo: 'enquiries', value: goes.id }, user: { relationTo: 'users', value: 1 } } })
    await night(1)
    expect(await now(goes.id)).not.toBeNull()
    await night(2)
    expect([await now(goes.id), (await now(stays.id))?.id, (await now(used.id))?.id]).toEqual([null, stays.id, used.id])
    expect((await jobs()).map((j) => j.input?.enquiry)).toEqual([stays.id])
    const { rows } = await payload.db.pool.query(`SELECT (SELECT count(*) FROM payload_preferences WHERE key LIKE 'collection-enquiries-%') + (SELECT count(*) FROM payload_locked_documents) AS left`)
    expect(Number(rows[0].left)).toBe(0)
    expect((await recorded(goes.id)).at(-1)).toBe('system: deleted')
    expect(inspect(vi.mocked(payload.logger.error).mock.calls)).toBe('[]')
  })
  it('a night that did not come is made up, and one request that cannot go holds up none of the others', async () => {
    const late = await make({ doNotUse: true, goesOn: day(1) }), stuck = await make({ doNotUse: true, goesOn: day(1) }), more = await make({ doNotUse: true, goesOn: day(2) })
    const real = payload.delete.bind(payload), warn = vi.spyOn(payload.logger, 'warn').mockImplementation(() => undefined as never)
    vi.spyOn(payload, 'delete').mockImplementation(((a: { id?: number; collection: string }) => { if (a.collection === 'enquiries' && a.id === stuck.id) throw new Error('No. Anita Test cannot go.'); return real(a as never) }) as never)
    await night(6)
    expect([await now(late.id), (await now(stuck.id))?.id, await now(more.id)]).toEqual([null, stuck.id, null])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(inspect(warn.mock.calls, { depth: 9 })).not.toMatch(/Anita/)
    vi.mocked(payload.delete).mockRestore()
    await night(7)
    expect(await now(stuck.id)).toBeNull()
  })
  it('one that still cannot go is named on the first screen, and its page does not promise it any more', async () => {
    const past = async (days: number) => { const { id } = await make({ doNotUse: true }); await payload.db.updateOne({ collection: 'enquiries', id, data: { goesOn: day(-days) } as never }); return id }
    // What was marked in the evening goes in the night after it.
    const evening = await past(1)
    expect(await firstScreen()).not.toMatch(/could not be deleted/)
    expect(inWords(page((await now(evening))!))).toContain('It is deleted for good in the coming night.')
    const stuck = await past(2)
    const html = await firstScreen(), link = html.match(/<a href="([^"]*)">One request whose day has come<\/a> could not be deleted\./)![1].replaceAll('&amp;', '&')
    expect(inWords(html)).toContain('could not be deleted. The site tries again every night. If it is still here in two days, tell whoever looks after the site.')
    expect((await ask('GET', `/enquiries?depth=0&${link.split('?')[1]}`, 'editor')).json.docs!.map((d) => d.id)).toEqual([stuck])
    expect(await firstScreen('contributor')).not.toMatch(/could not be deleted/)
    expect(inWords(page((await now(stuck))!))).toContain(`It should have been deleted on ${dayInWords(day(-2))}. That did not work. The site tries again every night.`)
  })
  it('one whose tick was taken away while the night was at work stays', async () => {
    const two = [await make({ doNotUse: true, goesOn: day(1) }), await make({ doNotUse: true, goesOn: day(1) })], real = payload.delete.bind(payload)
    let first = true
    vi.spyOn(payload, 'delete').mockImplementation((async (a: { id?: number; collection: string }) => { if (a.collection === 'enquiries' && first) { first = false; await edit(two.find(({ id }) => id !== a.id)!.id, { doNotUse: false }) } return real(a as never) }) as never)
    await night(2)
    expect((await payload.find({ collection: 'enquiries', depth: 0 })).docs.map((d) => d.doNotUse)).toEqual([false])
  })
  it('the owner who deletes a request by hand leaves nothing of it in the queue either', async () => {
    const { id } = await make()
    const queued = (data: object) => payload.create({ collection: 'payload-jobs' as never, data: { taskSlug: 'mail-enquiry', input: { enquiry: id }, ...data } as never }) as unknown as Promise<Job>
    await queued({ hasError: true })
    // The one that is being sent at this moment writes down how it went, and needs its place for that.
    const { id: running } = await queued({ processing: true })
    expect((await ask('DELETE', `/enquiries/${id}`, 'editor')).status).toBe(403)
    expect((await ask('DELETE', `/enquiries/${id}`, 'owner')).status).toBe(200)
    expect((await jobs()).map((j) => j.id)).toEqual([running])
  })
  it('without one, the first screen reminds the house after a month, in one line that leads to exactly those', async () => {
    const marked = async (days: number, more: Partial<Enquiry> = {}) => {
      const { id } = await make({ doNotUse: true, ...more })
      await payload.db.updateOne({ collection: 'enquiries', id, data: { markedOn: new Date(Date.now() - days * DAY).toISOString() } as never })
      return id
    }
    await marked(29); await marked(40, { goesOn: day(5) })
    expect(await firstScreen()).not.toMatch(/no day on which/)
    const first = await marked(31)
    expect(inWords(await firstScreen())).toContain('One request that is not used any more has no day on which it is deleted.')
    const second = await marked(90)
    const html = await firstScreen(), link = html.match(/<a href="([^"]*)">2 requests that are not used any more<\/a> have no day on which they are deleted\./)![1].replaceAll('&amp;', '&')
    expect((await ask('GET', `/enquiries?depth=0&${link.split('?')[1]}`, 'editor')).json.docs!.map((d) => d.id).sort()).toEqual([first, second].sort())
    expect(await firstScreen('contributor')).not.toMatch(/no day on which|request that/)
  })
  it('the record of changes says who set the tick, the day and that it was taken away, and names nobody', async () => {
    const { id } = await make()
    await edit(id, { doNotUse: true }); await edit(id, { goesOn: day(9) }); await edit(id, { notes: 'x' }); await edit(id, { doNotUse: false })
    expect(await recorded(id)).toEqual(['system: created', 'editor@test.invalid: not to be used any more, no day set', `editor@test.invalid: not to be used any more, deleted on ${dayInWords(day(9))}`, 'editor@test.invalid: updated', 'editor@test.invalid: to be used again'])
    const { docs } = await payload.find({ collection: 'audit-log', where: { area: { equals: 'enquiries' } }, pagination: false })
    expect(JSON.stringify(docs)).not.toMatch(/Anit|90000/)
  })
})
