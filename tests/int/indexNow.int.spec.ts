import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'

let payload: Payload
const KEY = 'a'.repeat(32), told: string[][] = []
const piece = (data: Record<string, unknown>, draft = false) => payload.create({ collection: 'pieces', data: data as never, draft })
/** What the admin sends when somebody presses a button; every save says in the address whether it is a draft. */
const change = (id: number, data: Record<string, unknown>, draft = false) => payload.update({ collection: 'pieces', id, data: data as never, draft, req: { query: { draft: String(draft) } } as never })
const site = 'https://kirthi.test'

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => {
  told.length = 0
  for (const [k, v] of Object.entries({ INDEXNOW_KEY: KEY, NEXT_PUBLIC_SITE_URL: site, VERCEL_ENV: 'production' })) vi.stubEnv(k, v)
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (to, init) => {
    expect(String(to)).toBe('https://api.indexnow.org/indexnow')
    const said = JSON.parse(String(init?.body))
    expect(said).toMatchObject({ host: 'kirthi.test', key: KEY, keyLocation: `${site}/indexnow.txt` })
    told.push(said.urlList)
    return new Response(null, { status: 202 })
  })
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

describe('Bing is told', () => {
  it('of a page that is published, and of each change to it, but of no draft', async () => {
    const p = await piece({ name: 'Bell earrings', _status: 'draft' }, true)
    expect(told).toEqual([])
    await change(p.id, { _status: 'published' })
    await change(p.id, { name: 'Bell earrings in gold', _status: 'draft' }, true)
    expect(told).toEqual([[`${site}/shop/bell-earrings`]])
    await change(p.id, { name: 'Bell earrings in gold', _status: 'published' })
    expect(told).toEqual([[`${site}/shop/bell-earrings`], [`${site}/shop/bell-earrings`]])
  })
  it('of both addresses when a page moves, so that the old one is looked at again too', async () => {
    const p = await piece({ name: 'Coil bangle', _status: 'published' })
    await change(p.id, { slug: 'coiled-bangle', _status: 'published' })
    expect(told).toEqual([[`${site}/shop/coil-bangle`], [`${site}/shop/coiled-bangle`, `${site}/shop/coil-bangle`]])
  })
  it('of a page that is taken down, and of one that goes into the trash, and then no more', async () => {
    const down = await piece({ name: 'Drop pendant', _status: 'published' }), thrown = await piece({ name: 'Edge ring', _status: 'published' })
    told.length = 0
    await change(down.id, { _status: 'draft' })
    await change(thrown.id, { deletedAt: new Date().toISOString() })
    expect(told).toEqual([[`${site}/shop/drop-pendant`], [`${site}/shop/edge-ring`]])
    await change(down.id, { name: 'Drop pendant, once more', _status: 'draft' }, true)
    expect(told).toHaveLength(2)
  })
  it('once when a page is hidden from search engines, and not again while it is', async () => {
    const p = await piece({ name: 'Fern brooch', _status: 'published' })
    told.length = 0
    for (const name of ['Fern brooch', 'Fern brooch in gold']) await change(p.id, { name, seo: { noindex: true }, _status: 'published' })
    expect(told).toEqual([[`${site}/shop/fern-brooch`]])
    await change(p.id, { _status: 'draft' })
    expect(told).toHaveLength(1)
  })
  it('of the home page', async () => {
    await payload.updateGlobal({ slug: 'home', data: { kicker: 'A house in Kochi and Calicut.' } as never })
    expect(told).toEqual([[`${site}/`]])
  })
  it('of nothing at an address of the host, in a preview or without a key', async () => {
    for (const [k, v] of [['NEXT_PUBLIC_SITE_URL', 'https://kirthi.vercel.app'], ['VERCEL_ENV', 'preview'], ['INDEXNOW_KEY', '']]) {
      vi.stubEnv(k, v)
      await piece({ name: `Not told ${k}`, _status: 'published' })
      vi.unstubAllEnvs()
      for (const [a, b] of Object.entries({ INDEXNOW_KEY: KEY, NEXT_PUBLIC_SITE_URL: site, VERCEL_ENV: 'production' })) vi.stubEnv(a, b)
    }
    expect(told).toEqual([])
  })
  it('and when it does not answer the page is published all the same', async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new Error('gone'))
    expect((await piece({ name: 'Garnet ring', _status: 'published' }))._status).toBe('published')
  })
})
