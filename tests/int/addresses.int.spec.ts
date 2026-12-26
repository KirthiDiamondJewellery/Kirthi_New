import { NextRequest } from 'next/server'
import { handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/** The site lives at one address, answers at others too, and sends old ones on. Asked the way a browser asks. */
const HOUSE = 'https://house.test'
const OWNER = { email: 'owner@test.invalid', password: 'a long enough pass phrase' }
let payload: Payload, config: never
/** What a page at `from` sends to the site at `at`. */
const send = (at: string, path: string, body: object, headers: Record<string, string>, method = 'POST') =>
  handleEndpoints({ config, request: new Request(at + path, { method, headers: { host: new URL(at).host, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }) })
const signIn = async (at: string) => (await send(at, '/api/users/login', OWNER, { origin: at })).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')

beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', HOUSE)
  config = (await import('@/payload.config')).default as never
  payload = await (await import('payload')).getPayload({ config: await config })
  await payload.create({ collection: 'users', data: { ...OWNER, role: 'owner' } })
}, 120_000)
afterAll(async () => { vi.unstubAllEnvs(); await payload.db.destroy?.() })

describe('the admin', () => {
  it.each([HOUSE, 'https://kirthi-new.vercel.app', 'https://kirthi-new-git-main-house.vercel.app', 'http://127.0.0.1:3000'])('signs in and saves at %s, an address of the site', async (at) => {
    const cookie = await signIn(at)
    expect((await send(at, '/api/timeline', { year: '1984', title: 'A year', text: 'Words' }, { cookie, origin: at })).status).toBe(201)
    expect((await send(at, '/api/users/refresh-token', {}, { cookie, origin: at })).status).toBe(200)
  })
  it.each([
    ['another site', { origin: 'https://evil.test' }], ['another site at the same host', { origin: 'https://other.vercel.app' }], ['a name that begins like ours', { origin: 'https://house.test.evil.test' }],
    ['a page without a name', { origin: 'null' }], ['a page elsewhere that leaves its name out', { 'sec-fetch-site': 'cross-site' }], ['somebody who says nothing at all', {}],
  ])('takes nothing from %s, although the browser of the owner sends the sign-in along', async (_, headers) => {
    for (const at of [HOUSE, 'https://kirthi-new.vercel.app']) {
      const cookie = await signIn(at), before = (await payload.count({ collection: 'timeline' })).totalDocs
      expect((await send(at, '/api/timeline', { year: '1985', title: 'A year', text: 'Words' }, { cookie, ...(headers as Record<string, string>) })).status).toBe(403)
      expect((await payload.count({ collection: 'timeline' })).totalDocs).toBe(before)
    }
  })
  it('takes nothing from a page of its own name that came over an open line, where anybody on the way can write it', async () => {
    const cookie = await signIn(HOUSE), save = (origin: string) => send(HOUSE, '/api/timeline', { year: '1986', title: 'A year', text: 'Words' }, { cookie, origin, 'x-forwarded-proto': 'https' })
    expect((await save('http://house.test')).status).toBe(403)
    expect((await save(HOUSE)).status).toBe(201)
  })
  it('names no address, so that its pages speak to the one they were opened at', async () => {
    const { serverURL, admin } = await config as unknown as { serverURL: string; admin: { livePreview: { url: (a: object) => string } } }
    expect(serverURL).toBeFalsy()
    expect(admin.livePreview.url({ data: { slug: 'aurora' }, collectionConfig: { slug: 'pieces' } })).toBe('/preview?path=%2Fshop%2Faurora')
  })
  it('sends the link for a new password to the site’s own address, whatever name a stranger asks under', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.house.test')
    const mails: { html: string }[] = [], was = payload.sendEmail
    payload.sendEmail = async (m) => { mails.push(m as never) }
    try {
      await send('https://evil.test', '/api/users/forgot-password', { email: OWNER.email }, { origin: 'https://evil.test', 'x-forwarded-host': 'evil.test' })
      await vi.waitFor(() => expect(mails).toHaveLength(1))
      expect(mails[0].html).toContain(`href="${HOUSE}/admin/reset/`)
      expect(mails[0].html).not.toContain('evil')
    } finally { payload.sendEmail = was; vi.stubEnv('SMTP_HOST', '') }
  })
})

describe('an old address that somebody types in the admin', () => {
  let cookie = ''
  const add = async (from: string, to: string) => {
    const r = await send(HOUSE, '/api/redirects', { from, to }, { cookie, origin: HOUSE })
    const j = (await r.json()) as { doc?: { from: string; to: string }; errors?: { message: string }[] }
    return j.doc ? `${j.doc.from} > ${j.doc.to}` : j.errors![0].message
  }
  /** Goes there as a browser does, through the real door and with the real list, and on to where it is sent. */
  const follow = async (path: string) => {
    vi.resetModules()
    const { proxy } = await import('@/proxy'), steps: string[] = []
    for (let at = new URL(path, HOUSE); steps.length < 6;) {
      const r = await proxy(new NextRequest(at, { headers: { host: at.host } })), to = r.headers.get('location')
      if (!to) { steps.push(r.headers.get('x-middleware-next') === '1' ? 'opens' : String(r.status)); break }
      at = new URL(to)
      steps.push(`${r.status} ${at.href.replace(HOUSE, '')}`)
      if (at.host !== 'house.test') break
    }
    return steps.join(', ')
  }
  beforeAll(async () => {
    const { GET } = await import('@/app/(frontend)/site-index/route')
    vi.stubGlobal('fetch', async (url: string) => { expect(url).toBe(`${HOUSE}/site-index`); return GET() })
    cookie = await signIn(HOUSE)
  })
  beforeEach(async () => { await payload.delete({ collection: 'redirects', where: { id: { exists: true } } }) })
  afterAll(() => { vi.unstubAllGlobals() })

  it.each([
    ['with é', '/running-café', '/running-caf%C3%A9'], ['with é made of two signs', '/running-cafe\u0301', '/running-caf%C3%A9'], ['in Malayalam', '/running വിവാഹം', '/running%20%E0%B4%B5%E0%B4%BF%E0%B4%B5%E0%B4%BE%E0%B4%B9%E0%B4%82'],
    ['with a blank', '/running our story.html', '/running%20our%20story.html'], ['as the browser shows it, in signs', '/running-caf%C3%A9', '/running-caf%C3%A9'], ['with a percent sign', '/100%', '/100%25'],
    ['as a whole address of this site', 'https://www.house.test/old-page', '/old-page'],
  ])('%s leads to its page, in one step', async (_, typed, asked) => {
    expect(await add(typed, '/shop')).toMatch(/ > \/shop$/)
    expect(await follow(asked)).toBe('301 /shop, opens')
    expect(await follow(asked.replace('/r', '/R'))).toBe('301 /shop, opens')
  })
  it.each(['http://www.house.test/shop', 'https://house.test/shop', 'https://HOUSE.test:443/Shop/', 'http://house.test:80/shop', 'www.house.test/shop', 'house.test./shop'])('leads to a page of this site also when that is typed as %s', async (to) => {
    expect(await add('/running-plain', to)).toBe('/running-plain > /shop')
    expect(await follow('/running-plain')).toBe('301 /shop, opens')
  })
  it.each(['http://www.house.test/running-loop', 'https://HOUSE.test/running-loop/', 'house.test/running-loop'])('cannot lead back to itself, not as %s either', async (to) => {
    expect(await add('/running-loop', to)).toBe('A page cannot redirect to itself.')
  })
  it('that belongs to another site is refused, with what to write instead', async () => {
    expect(await add('https://elsewhere.test/old', '/shop')).toMatch(/another site.*such as \/old-page/)
    expect(await add('/partner', 'https://elsewhere.test/Page?a=1')).toBe('/partner > https://elsewhere.test/Page?a=1')
    expect(await follow('/partner')).toBe('301 https://elsewhere.test/Page?a=1')
  })
  it('leads to another site as well when a telephone began the address with a capital letter, and not to half an address', async () => {
    expect(await add('/friends', 'Https://Elsewhere.test/Page')).toBe('/friends > https://elsewhere.test/Page')
    expect(await follow('/friends')).toBe('301 https://elsewhere.test/Page')
    for (const half of ['https://', 'https://else where.test/page', '//elsewhere.test/page']) expect(await add('/half', half)).toBe('To send visitors to another site, write its full address, starting with https://.')
  })
  it('does not go round when a rule is older than the site’s name', async () => {
    const rule = (from: string, to: string) => payload.create({ collection: 'redirects', data: { from, to }, context: { skipChecks: true } })
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://kirthi-new.vercel.app')
    try { await rule('/round', 'https://www.house.test/round'); await rule('/on', 'https://www.house.test/shop') } finally { vi.stubEnv('NEXT_PUBLIC_SITE_URL', HOUSE) }
    expect((await payload.find({ collection: 'redirects', sort: 'from' })).docs.map((r) => r.to)).toEqual(['https://www.house.test/shop', 'https://www.house.test/round'])
    expect(await follow('/on')).toBe('301 /shop, opens')
    expect(await follow('/round')).toBe('404')
  })
  it('that nobody has entered ends in one step as well, however it is written, and never leaves the site', async () => {
    expect(await follow('/Nothing-Caf%C3%A9')).toBe('301 /nothing-caf%C3%A9, 404')
    expect(await follow('/%E0%A4%A')).toMatch(/^(301 [^,]+, )?404$/)
    for (const trick of ['/%5Cevil.test/X', '/%09/evil.test/X', '/%2F%2Fevil.test/X', '/%5C%5Cevil.test/X', '/%0A/evil.test/X']) expect(await follow(trick), trick).toMatch(/^(301 \/[^/\\][^,]*, )?404$/)
  })
})
