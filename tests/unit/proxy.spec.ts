import { readdirSync, readFileSync } from 'fs'
import { unstable_doesMiddlewareMatch as runsFor, unstable_getResponseFromNextConfig as answers } from 'next/experimental/testing/server'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signTime } from '@/lib/enquiry'
import nextConfig from '../../next.config'

const visit = async (path: string, headers: Record<string, string> = {}) => {
  const { proxy } = await import('@/proxy')
  const r = await proxy(new NextRequest(`http://house.test${path}`, { headers: { host: 'house.test', ...headers } }))
  return { status: r.status, to: r.headers.get('location'), shows: r.headers.get('x-middleware-rewrite'), opens: r.headers.get('x-middleware-next') === '1', robots: r.headers.get('x-robots-tag') }
}
const rules = [{ from: '/about', to: '/maison' }, { from: '/post/*', to: '/journal' }, { from: '/retired', to: '', gone: true }, { from: '/early', to: '/not-yet' }, { from: '/old-map.xml', to: '/sitemap.xml' }, { from: '/there', to: 'https://elsewhere.test/x' }, { from: '/there-too', to: 'HTTPS://Elsewhere.test/X' }]
let asked: { url: string; headers: Record<string, string> }[] = []
let paths: string[] = []
/** How the list is read: at once, unless a test says otherwise. */
let answer: (signal: AbortSignal) => Promise<unknown>
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://house.test')
  vi.stubEnv('PAYLOAD_SECRET', 'the secret of the house')
  asked = []
  paths = ['/', '/shop', '/journal', '/maison']
  answer = async () => undefined
  vi.stubGlobal('fetch', async (url: string, init: { headers?: Record<string, string>; signal: AbortSignal }) => { asked.push({ url, headers: init.headers ?? {} }); await answer(init.signal); return Response.json({ paths, redirects: rules }) })
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers() })

describe('an address that does not exist', () => {
  it('leads to the Boutique for the time being when it is that of a kind of piece, because there may be one again tomorrow', async () => {
    for (const path of ['/shop/kinds/rings', '/shop/kinds/rings/page/2', '/shop/ready', '/shop/ready/page/3']) expect([path, await visit(path)]).toEqual([path, expect.objectContaining({ status: 307, to: 'http://house.test/shop' })])
    for (const path of ['/shop/kinds', '/shop/readymade', '/shop/kinds/rings/x', '/shop/ready/2']) expect([path, (await visit(path)).shows]).toEqual([path, expect.stringContaining('page-not-found')])
    paths.push('/shop/kinds/rings')
    vi.resetModules()
    expect((await visit('/shop/kinds/rings')).opens).toBe(true)
    expect((await visit('/shop/kinds/rings/page/9')).status).toBe(404)
  })
  it('is answered at the door, also when a visitor brings a preview cookie of their own making', async () => {
    expect(await visit('/never')).toMatchObject({ status: 404, shows: 'http://house.test/page-not-found' })
    expect(await visit('/never', { cookie: '__prerender_bypass=made-up' })).toMatchObject({ status: 404, shows: 'http://house.test/page-not-found' })
    expect((await visit('/shop')).opens).toBe(true)
  })
  it('is let through to somebody who has opened a preview in the last hours: the page may not be published yet', async () => {
    const { PREVIEW, previewMark } = await import('@/lib/preview'), HOUR = 3600_000
    const mark = (at: number, secret = 'the secret of the house') => signTime(`${secret}:preview`, at)
    expect((await visit('/never', { cookie: `${PREVIEW}=${previewMark()}` })).opens).toBe(true)
    expect((await visit('/never', { cookie: `${PREVIEW}=${mark(Date.now() - 7 * HOUR)}` })).opens).toBe(true)
    const wrong = ['', 'made-up', mark(Date.now() - 9 * HOUR), mark(Date.now(), 'another secret'), signTime('the secret of the house'), `${Date.now()}.${mark(1).split('.')[1]}`]
    for (const value of wrong) expect((await visit('/never', { cookie: `${PREVIEW}=${value}` })).status, value).toBe(404)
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

describe('the list of addresses', () => {
  /** What a database does that has fallen silent: nothing, until whoever asks gives up. */
  const silent = (signal?: AbortSignal) => new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason)))
  const timed = async (path: string) => { const t = performance.now(), r = await visit(path); return { ...r, took: performance.now() - t } }
  it('goes on being used while a new one does not come: nobody waits for it longer than a moment', async () => {
    const now = Date.now.bind(Date)
    let later = 0
    vi.spyOn(Date, 'now').mockImplementation(() => now() + later)
    await visit('/shop')
    later = 60_000
    answer = silent
    const [page, old] = await Promise.all([timed('/shop'), timed('/about')])
    expect(page).toMatchObject({ opens: true })
    expect(old).toMatchObject({ status: 301, to: 'http://house.test/maison' })
    expect(Math.max(page.took, old.took)).toBeLessThan(900)
    // Whoever comes while the same one is still awaited does not wait anew.
    for (const path of ['/', '/shop', '/about']) expect((await timed(path)).took, path).toBeLessThan(100)
    expect(asked).toHaveLength(2)
    expect((await timed('/never')).status).toBe(404)
    // Once it has not come, it is left alone for a while, and nobody waits at all.
    const before = asked.length
    for (const path of ['/shop', '/about', '/never']) expect((await timed(path)).took, path).toBeLessThan(100)
    expect(asked.length).toBe(before)
    // Then it is asked for again: a question that got no answer does not stand in the way of the next one.
    later += 6_000
    answer = async () => undefined
    paths.push('/new')
    expect((await visit('/new')).opens).toBe(true)
  }, 15_000)
  it('is not waited for without end by the first visitor either: then the page decides', async () => {
    answer = silent
    const first = await timed('/shop')
    expect(first).toMatchObject({ opens: true })
    expect(first.took).toBeLessThan(3500)
    expect(await timed('/anything')).toMatchObject({ opens: true })
    expect(asked.length).toBe(1)
  }, 15_000)
  it('is read again a few seconds after a failure, and old addresses work again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 })
    answer = async () => { throw new Error('gone') }
    expect((await visit('/about')).opens).toBe(true)
    answer = async () => undefined
    vi.setSystemTime(1_005_100)
    expect((await visit('/about')).to).toBe('http://house.test/maison')
  })
  it('is read to the end, also when the visitor has his answer already', async () => {
    const kept: Promise<unknown>[] = [], { proxy } = await import('@/proxy')
    await proxy(new NextRequest('http://house.test/shop', { headers: { host: 'house.test' } }), { waitUntil: (p: Promise<unknown>) => { kept.push(p) } } as never)
    expect(kept).toHaveLength(1)
  })
})

describe('what the site answers without a page', () => {
  const order = '0a1b2c3d4e'.repeat(4)
  /** Every address in the code that is answered by a route, read from the folders themselves. */
  const routes = readdirSync('src/app/(frontend)', { recursive: true, encoding: 'utf8' }).filter((f) => /(^|\/)route\.tsx?$/.test(f)).map((f) => '/' + f.replace(/\/route\.tsx?$/, '').replace('[token]', order))
  it('is let through, the calls of the host by the clock above all: at the door each of them would get the page “not found”, and nobody would notice', async () => {
    const timed = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { crons: { path: string }[] }).crons.map((c) => c.path).filter((p) => !p.startsWith('/api/'))
    expect(timed).toEqual(expect.arrayContaining(['/gold-rate/refresh', '/housekeeping', '/orders/tidy']))
    expect(routes.length).toBeGreaterThan(9)
    for (const path of new Set([...timed, ...routes])) expect((await visit(path)).opens, path).toBe(true)
  })
  it('so is the form of a piece, an order and a complaint, which are on no list, and nothing that only looks like one', async () => {
    const there = [`/buy/lotus-ring?from=${order}`, `/order/${order}`, `/order/${order}/step`, '/order/return?razorpay_payment_id=pay_1', '/order/unknown', '/complaints/7KQ2M9XRTW']
    for (const path of there) expect((await visit(path)).opens, path).toBe(true)
    for (const path of ['/buy', '/buy/lotus/ring', '/order', '/order/known', `/order/${order.slice(1)}`, `/order/${order}0`, `/order/${order}/more`, '/orders', '/complaints', '/complaints/a/b', '/who-you-buy-from']) expect((await visit(path)).status, path).toBe(404)
    // The two pages are found once they exist, as every page is.
    paths.push('/complaints', '/who-you-buy-from')
    vi.resetModules()
    for (const path of ['/complaints', '/who-you-buy-from']) expect((await visit(path)).opens, path).toBe(true)
    // What belongs to one buyer stays out of search, and the two pages do not.
    const robots = async (path: string) => (await answers({ url: `http://house.test${path}`, nextConfig })).headers.get('x-robots-tag')
    for (const path of there) expect(await robots(path), path).toBe('noindex, nofollow')
    for (const path of ['/shop/lotus-ring', '/complaints', '/who-you-buy-from', '/order-of-merit']) expect(await robots(path), path).toBeNull()
  })
})

describe('an old address', () => {
  it('reaches its page in one step, however it is written, and keeps the marks of a campaign', async () => {
    expect(await visit('/About/')).toMatchObject({ status: 301, to: 'http://house.test/maison' })
    expect(await visit('/post/some-article?utm_source=letter')).toMatchObject({ status: 301, to: 'http://house.test/journal?utm_source=letter' })
    expect((await visit('/there?a=1')).to).toBe('https://elsewhere.test/x')
    expect((await visit('/there-too')).to).toBe('https://elsewhere.test/X')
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
  it('on www is also true of the admin, where the door is not asked otherwise', async () => {
    const { config } = await import('@/proxy'), nextConfig = {}
    const asks = (url: string, host: string) => runsFor({ config, nextConfig, url, headers: { host } })
    for (const path of ['/admin', '/admin/collections/pieces']) {
      expect([asks(path, 'www.house.test'), asks(path, 'house.test')], path).toEqual([true, false])
      expect(await visit(path, { host: 'www.house.test' })).toMatchObject({ status: 301, to: `https://house.test${path}` })
    }
    expect(['/shop', '/about.html', '/api/users/me', '/_next/static/x.js'].map((p) => asks(p, 'house.test'))).toEqual([true, true, false, false])
  })
})

describe('an address with two slashes', () => {
  it('leads to the page of this site, and never to a site whose name stands behind them', async () => {
    for (const host of ['house.test', 'www.house.test']) for (const path of ['//evil.test', '//evil.test/', '///evil.test/x/', '//evil.test/a.png', '//evil.test/?a=1', '//EVIL.test', '//admin', '/shop//evil.test/']) {
      const { to } = await visit(path, { host })
      if (to) expect(new URL(to).host, `${host} ${path}`).toBe('house.test')
    }
    expect((await visit('//evil.test/a.png', { host: 'www.house.test' })).to).toBe('https://house.test//evil.test/a.png')
    for (const path of ['//shop', '/shop//', '//Shop//?product=aurora']) expect(await visit(path), path).toMatchObject({ status: 301, to: 'http://house.test/shop' })
    expect((await visit('//about/')).to).toBe('http://house.test/maison')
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
  it('stays out of search as a preview, even under a name of the house', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await visit('/shop')).toMatchObject({ opens: true, robots: 'noindex' })
  })
  it('is read behind the host’s own lock with the key the host gives it', async () => {
    vi.stubEnv('VERCEL_AUTOMATION_BYPASS_SECRET', 'key-of-the-host')
    await visit('/shop')
    expect(asked[0].headers['x-vercel-protection-bypass']).toBe('key-of-the-host')
  })
})
