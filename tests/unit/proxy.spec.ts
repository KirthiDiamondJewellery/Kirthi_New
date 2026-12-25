import { readdirSync, readFileSync } from 'fs'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const draft = { isEnabled: false }
vi.mock('next/headers', () => ({ draftMode: async () => draft }))
const visit = async (path: string, headers: Record<string, string> = {}) => {
  const { proxy } = await import('@/proxy')
  const r = await proxy(new NextRequest(`http://house.test${path}`, { headers: { host: 'house.test', ...headers } }))
  return { status: r.status, to: r.headers.get('location'), shows: r.headers.get('x-middleware-rewrite'), opens: r.headers.get('x-middleware-next') === '1', robots: r.headers.get('x-robots-tag') }
}
const rules = [{ from: '/about', to: '/maison' }, { from: '/post/*', to: '/journal' }, { from: '/retired', to: '', gone: true }, { from: '/early', to: '/not-yet' }, { from: '/old-map.xml', to: '/sitemap.xml' }, { from: '/there', to: 'https://elsewhere.test/x' }]
let asked: { url: string; headers: Record<string, string> }[] = []
let paths: string[] = []
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://house.test')
  draft.isEnabled = false
  asked = []
  paths = ['/', '/shop', '/journal', '/maison']
  vi.stubGlobal('fetch', async (url: string, init: { headers?: Record<string, string> }) => { asked.push({ url, headers: init.headers ?? {} }); return Response.json({ paths, redirects: rules }) })
})
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })

describe('an address that does not exist', () => {
  it('is answered at the door, also when a visitor brings a preview cookie of their own making', async () => {
    expect(await visit('/never')).toMatchObject({ status: 404, shows: 'http://house.test/page-not-found' })
    expect(await visit('/never', { cookie: '__prerender_bypass=made-up' })).toMatchObject({ status: 404, shows: 'http://house.test/page-not-found' })
    expect((await visit('/shop')).opens).toBe(true)
  })
  it('is let through to somebody who really previews: the page may not be published yet', async () => {
    draft.isEnabled = true
    expect((await visit('/never', { cookie: '__prerender_bypass=real' })).opens).toBe(true)
  })
  it('that was removed for good says so on a page of the house, with a way on', async () => {
    expect(await visit('/retired')).toMatchObject({ status: 410, shows: 'http://house.test/page-removed' })
  })
  it('whose new page is not published yet is simply not there', async () => {
    expect((await visit('/early')).status).toBe(404)
  })
  it('is found one second after it is published, also when somebody asked for it just before', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 })
    expect((await visit('/shop/aurora')).status).toBe(404)
    paths.push('/shop/aurora')
    vi.setSystemTime(1_001_100)
    expect((await visit('/shop/aurora')).opens).toBe(true)
  })
  it('costs next to nothing, however many are asked for', async () => {
    await Promise.all(Array.from({ length: 200 }, (_, i) => visit(`/junk-${i}`)))
    expect(asked.length).toBeLessThan(3)
  })
})

describe('what the site answers without a page', () => {
  /** Every address in the code that is answered by a route, read from the folders themselves. */
  const routes = readdirSync('src/app/(frontend)', { recursive: true, encoding: 'utf8' }).filter((f) => /(^|\/)route\.tsx?$/.test(f)).map((f) => '/' + f.replace(/\/route\.tsx?$/, ''))
  it('is let through, the calls of the host by the clock above all: at the door each of them would get the page “not found”, and nobody would notice', async () => {
    const timed = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { crons: { path: string }[] }).crons.map((c) => c.path).filter((p) => !p.startsWith('/api/'))
    expect(timed).toEqual(expect.arrayContaining(['/gold-rate/refresh', '/housekeeping']))
    expect(routes.length).toBeGreaterThan(9)
    for (const path of new Set([...timed, ...routes])) expect((await visit(path)).opens, path).toBe(true)
  })
})

describe('an old address', () => {
  it('reaches its page in one step, however it is written, and keeps the marks of a campaign', async () => {
    expect(await visit('/About/')).toMatchObject({ status: 301, to: 'http://house.test/maison' })
    expect(await visit('/post/some-article?utm_source=letter')).toMatchObject({ status: 301, to: 'http://house.test/journal?utm_source=letter' })
    expect((await visit('/there?a=1')).to).toBe('https://elsewhere.test/x')
    expect((await visit('/shop?product=aurora')).to).toBe('http://house.test/shop')
    expect((await visit('/Shop/?product=aurora&utm_source=letter')).to).toBe('http://house.test/shop?utm_source=letter')
    expect((await visit('/journal?category=bridal')).opens).toBe(true)
  })
  it('on www needs no second step', async () => {
    const www = { host: 'www.house.test' }
    expect(await visit('/About/', www)).toMatchObject({ status: 301, to: 'https://house.test/maison' })
    expect((await visit('/Shop/', www)).to).toBe('https://house.test/shop')
    expect((await visit('/shop?utm_source=letter', www)).to).toBe('https://house.test/shop?utm_source=letter')
    expect((await visit('/logo.png', www)).to).toBe('https://house.test/logo.png')
    expect((await visit('/', www)).to).toBe('https://house.test/')
  })
})

describe('the same site under another name', () => {
  it('can be opened there, and stays out of search', async () => {
    expect(await visit('/shop', { host: 'something.host.example' })).toMatchObject({ opens: true, robots: 'noindex' })
    expect(await visit('/shop')).toMatchObject({ opens: true, robots: null })
  })
  it('stays out of search while the house itself lives at an address of the host, before the move', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://kirthi-new.vercel.app')
    expect(await visit('/shop', { host: 'kirthi-new.vercel.app' })).toMatchObject({ opens: true, robots: 'noindex' })
  })
  it('is read behind the host’s own lock with the key the host gives it', async () => {
    vi.stubEnv('VERCEL_AUTOMATION_BYPASS_SECRET', 'key-of-the-host')
    await visit('/shop')
    expect(asked[0].headers['x-vercel-protection-bypass']).toBe('key-of-the-host')
  })
})
