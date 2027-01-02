import { readFileSync } from 'node:fs'
import { getPayload, type Payload } from 'payload'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { JsonLd } from '@/components/JsonLd'
import { addressesNow } from '@/lib/addresses'
import { far } from '@/lib/goldRate'
import { isTimedCall } from '@/lib/timedCall'
import config from '@/payload.config'
import nextConfig from '../../next.config'

/** Single rules that nothing else would miss. Each of these tests was seen to fail when its rule was taken away. */
let payload: Payload
const make = (collection: string, data: object, more: object = {}) => payload.create({ collection: collection as 'pieces', data: data as never, ...more })
const picture = async (width = 40) => { const data = await sharp({ create: { width, height: 50, channels: 3, background: '#8a6a2c' } }).png().toBuffer(); return { data, mimetype: 'image/png', name: `${width}.png`, size: data.length } }
beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterEach(() => { vi.unstubAllEnvs() })
afterAll(async () => { await payload.db.destroy?.() })

describe('consent', () => {
  it.each(['bridal-stories', 'case-studies'])('%s need the tick and the paper, not one of the two', async (collection) => {
    const document = (await make('documents', { title: 'Consent', kind: 'Consent' }, { file: { ...(await picture()), name: `${collection}.png` } })).id
    const publish = (title: string, consent: object) => make(collection, { title, consent, _status: 'published' })
    for (const [what, consent] of [['neither', {}], ['only the tick', { confirmed: true }], ['only the paper', { document }]] as const) await expect(publish(what, consent), what).rejects.toThrow(/Consent to publish/)
    expect((await publish('Both', { confirmed: true, document })).id).toBeTruthy()
  })
})

describe('the words the house does not use', () => {
  const word = 'concierge'
  it.each([
    ['the facts', () => payload.updateGlobal({ slug: 'facts', data: { pricingBasis: `Ask our ${word}.` } as never })],
    ['an answer', () => make('faqs', { question: 'Who helps me?', answer: `Our ${word}.`, _status: 'published' })],
    ['a small list without drafts', () => make('authors', { name: 'A writer', credentials: `Your ${word}` })],
  ])('are stopped in %s', async (_, save) => { await expect(save()).rejects.toThrow(/concierge/i) })
})

describe('the gold rate', () => {
  it('moves by three in a hundred at most without somebody’s word', () => { expect([far(10000, 10300), far(10000, 10301), far(10000, 9700), far(10000, 9699)]).toEqual([false, true, false, true]) })
  it('typed by hand is not for a day to come, and never writes over what the site has noted for itself', async () => {
    const save = (data: object, internal = false) => payload.updateGlobal({ slug: 'gold-rate', data: data as never, context: { internal } })
    await save({ rate22: 11600, rateDate: new Date().toISOString(), heldRate22: 12400, heldReason: 'Far from the last one.', warned: 'told' }, true)
    await expect(save({ rateDate: new Date(Date.now() + 2 * 24 * 3600_000).toISOString() })).rejects.toThrow(/has not come yet/)
    expect(await save({ warnTo: 'house@guards.invalid', heldRate22: null, heldReason: null, warned: null })).toMatchObject({ heldRate22: 12400, heldReason: 'Far from the last one.', warned: 'told' })
  })
})

describe('the timed calls', () => {
  it('are all there, as often as they have to be', () => {
    expect(JSON.parse(readFileSync('vercel.json', 'utf8')).crons).toEqual([{ path: '/api/payload-jobs/run', schedule: '*/10 * * * *' }, { path: '/gold-rate/refresh', schedule: '15 3-13 * * *' }, { path: '/housekeeping', schedule: '40 18 * * *' }, { path: '/orders/tidy', schedule: '*/10 * * * *' }])
  })
  it('answer nobody while the secret is not set at all, and no stranger when it is', async () => {
    vi.stubEnv('CRON_SECRET', undefined)
    for (const authorization of ['Bearer undefined', 'Bearer', '']) expect(isTimedCall(new Headers({ authorization })), authorization).toBe(false)
    vi.stubEnv('CRON_SECRET', 'a-long-random-secret-for-the-host')
    for (const route of [await import('@/app/(frontend)/gold-rate/refresh/route'), await import('@/app/(frontend)/housekeeping/route'), await import('@/app/(frontend)/orders/tidy/route')]) expect((await route.GET(new Request('http://localhost/'))).status).toBe(401)
  })
})

describe('what reaches a browser', () => {
  it('cannot break out of the data for search engines', () => { expect(renderToStaticMarkup(createElement(JsonLd, { data: { name: '</script><script>alert(1)</script>' } })).match(/<\/script>/g)).toHaveLength(1) })
  it('runs scripts of the house alone', async () => {
    const policy = (await nextConfig.headers!()).flatMap((h) => h.headers).filter((h) => h.key === 'Content-Security-Policy').map((h) => h.value)[0]
    expect(policy).toContain("script-src 'self' 'unsafe-inline';")
  })
  it('is asked for once: the question whether a screen is dark or light, which makes Chrome fetch the first page again, is for the admin alone', async () => {
    const asks = (await nextConfig.headers!()).filter((h) => h.headers.some((x) => /-CH$/.test(x.key) || /Sec-CH/.test(x.value)))
    expect(asks.map((h) => h.source)).toEqual(['/admin/:path*'])
  })
  it('is no larger than a page can use, and no paper is a web page', async () => {
    const big = await make('media', { alt: 'x' }, { file: await picture(4000) }) as unknown as { width: number }
    expect(big.width).toBe(2880)
    const html = Buffer.from('<!doctype html><p>x</p>')
    await expect(make('documents', { title: 'x', kind: 'Certificate' }, { file: { data: html, mimetype: 'text/html', name: 'x.html', size: html.length } })).rejects.toThrow()
  })
})
it('nobody but the owner approves a picture extended with AI, also not together with the file', async () => {
  const original = (await make('media', { alt: 'A ring', provenance: 'original', source: 'Studio', takenOn: '2026-01-01' }, { file: await picture(41) })).id
  const send = async (role: string, width: number) => {
    const user = await make('users', { email: `${role}@guards.invalid`, password: 'a long enough pass phrase', role }) as unknown as object
    return make('media', { alt: 'A ring, longer at the top', provenance: 'ai-extended', sourceOriginal: original, aiTool: 'A tool', aiNote: 'Longer at the top', approved: true }, { file: await picture(width), user: { ...user, collection: 'users' }, overrideAccess: false }) as unknown as Promise<{ approved?: boolean; readyToPublish?: boolean }>
  }
  // The first account of a house is always its owner.
  const owners = await send('owner', 42), editors = await send('editor', 43)
  expect([owners.approved, owners.readyToPublish, editors.approved ?? false, editors.readyToPublish]).toEqual([true, true, false, false])
})
it('an address counts as a page only while the page is on the site', async () => {
  const there = async () => (await addressesNow(payload)).has('/a-page-of-the-house')
  const { id } = await make('pages', { title: 'A page', slug: 'a-page-of-the-house', _status: 'draft' }, { draft: true }), was = [await there()]
  for (const data of [{ _status: 'published' }, { _status: 'draft' }, { _status: 'published' }, { deletedAt: new Date().toISOString() }]) { await payload.update({ collection: 'pages', id, data: data as never }); was.push(await there()) }
  expect(was).toEqual([false, true, false, true, false])
})
it('the record of changes, which outlives a request, holds no customer’s name', async () => {
  await make('enquiries', { name: 'Anita Customer', phone: '+919000000001', status: 'new' })
  const log = (await payload.find({ collection: 'audit-log', where: { area: { equals: 'enquiries' } }, limit: 10 })).docs
  expect(log).toHaveLength(1); expect(JSON.stringify(log)).not.toContain('Anita')
})
