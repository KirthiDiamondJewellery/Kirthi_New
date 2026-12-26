import { EventEmitter } from 'node:events'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import { addressChecks } from '../../scripts/verify/addresses'
import { answerChecks } from '../../scripts/verify/answers'
import { joined } from '../../scripts/verify/join'
import { apart, aside, check, closeWithCheck, hear, key, plan, results, bringKey, withKey, type Result } from '../../scripts/verify/lib'
import { MARKERS, ONLY_HERE } from '../../scripts/verify/onlyHere'
import { PARTS, partOf } from '../../scripts/verify/parts'
import { runTogether } from '../../scripts/verify/reading'
import { writeReport } from '../../scripts/verify/report'
import { doors, fallsShort, measuredFirst, ofEachKind, photographed, secretNames, siteChecks, without } from '../../scripts/verify/site'
import { result } from '../../scripts/verify/tell.mjs'
import { ownAddress, trialAddress } from '../../scripts/verify/trial'

/** The frame around the checks: that none is missing without a word, that one which hangs is really over, that the report says what it does not know. */
const before = { ...plan }
beforeEach(() => { results.splice(0); vi.spyOn(console, 'log').mockImplementation(() => {}) })
afterEach(() => { Object.assign(plan, before); results.splice(0); vi.restoreAllMocks(); vi.unstubAllEnvs() })

it('tells a card with a photograph from one that has only the logo and the name', async () => {
  const logo = await sharp('public/logo.png').resize(143, 180, { fit: 'fill' }).png().toBuffer()
  const card = (behind: { input: Buffer; left?: number; top?: number }[]) => sharp({ create: { width: 1200, height: 630, channels: 3, background: '#18222a' } }).composite([...behind, { input: logo, left: 72, top: 72 }]).png().toBuffer()
  // A dark photograph with little in it, as pale as the card shows it.
  const photo = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 40, sigma: 6 } } }).png().toBuffer()
  expect([await photographed(await card([])), await photographed(await card([{ input: photo, left: 0, top: 0 }]))]).toEqual([false, true])
})

describe('a page that is read without its styles', () => {
  const said = (inside: string) => runTogether(`<html><head><title>One</title></head><body>${inside}</body></html>`)
  it('has parts that run into one another, and they are named', () => {
    expect(said('<a href="/shop"><span class="t">The Boutique</span><span class="d">Finished pieces</span></a>')).toEqual(['“The Boutique” and “Finished pieces”'])
    expect(said('<p>₹3,17,180<!-- --><span class="note">including GST</span></p>')).toEqual(['“₹3,17,180” and “including GST”'])
    expect(said('<p><b title="a > b">Name</b><span>Phone</span></p>')).toEqual(['“Name” and “Phone”'])
    expect(said('<label><span>Name</span><input name="name"/></label><label><span>Phone</span><input/></label>')).toEqual(['“Name” and “Phone”'])
  })
  it('or stand apart by a space, a line or a mark of their own', () => {
    for (const good of ['<a><span>The Boutique</span> <span>Finished pieces</span></a>', '<p>9<!-- --> pieces</p>', '<p>9<!-- -->pieces</p>', '<li>One</li><li>Two</li>', '<p>One<br/>Two</p>', '<h3>One</h3><span>Two</span>', '<p>A <b>half</b>word, the 1<sup>st</sup></p>',
      '<p><a href="/a">Read this</a>, and that</p>', '<p>“<em>Quiet</em>”</p>', '<span>One</span><script>two()</script> <span>Three</span>', '<span>One</span><svg><title>Two</title></svg> <span>Three</span>']) expect(said(good), good).toEqual([])
  })
})

describe('a run against a site that is online', () => {
  let server: http.Server, base: string
  beforeAll(async () => {
    server = http.createServer((_, res) => res.end('<!doctype html><title>x</title>'))
    await new Promise<void>((up) => server.listen(0, up))
    base = `http://localhost:${(server.address() as { port: number }).port}`
  })
  afterAll(() => { server.closeAllConnections(); server.close() })

  it('names every check there is, whether it runs there or not', async () => {
    plan.only = new Set()
    await siteChecks(base, base, {})
    await addressChecks(base, undefined, {})
    await answerChecks(base)
    const source = readdirSync('scripts/verify').map((f) => readFileSync(`scripts/verify/${f}`, 'utf8')).join('\n')
    const written = [...source.matchAll(/\b(?:check|filled)\('([\w-]+)', '([^']+)'/g)].map((m) => [m[1], m[2]]).filter(([id]) => id !== 'engine')
    const there = [...results.map((r) => [r.id, r.title]), ...ONLY_HERE], named = new Map(there as [string, string][])
    expect(new Set(there.map(([id]) => id)).size, 'no check is named twice').toBe(there.length)
    expect(written.filter(([id, title]) => named.get(id) !== title), 'every check in the code is run there, or listed as not run').toEqual([])
    const known = new Set(written.map(([id]) => id))
    expect(there.map(([id]) => id).filter((id) => !known.has(id) && !id.startsWith('e2e-')), 'nothing is listed that is no check').toEqual([])
  })
})

describe('the secrets that the build is searched for', () => {
  it('are all of them, each with a value that is found nowhere else', () => {
    const values: Record<string, string> = { PAYLOAD_SECRET: 'made for each run', DATABASE_URL: 'made for each run', ...MARKERS }
    expect(secretNames().filter((n) => !values[n])).toEqual([])
    expect(new Set(Object.values(MARKERS)).size).toBe(Object.keys(MARKERS).length)
    const source = ['src', 'scripts', 'tests'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('onlyHere.ts')).map((f) => readFileSync(`${d}/${f}`, 'utf8'))).join('\n')
    expect(Object.values(MARKERS).filter((m) => source.includes(m))).toEqual([])
  })
})

describe('the doors a stranger is sent to', () => {
  it('are all the lists and settings the site has', async () => {
    const cfg = await config, { lists, settings } = doors()
    expect(cfg.collections.map((c) => c.slug).filter((s) => !lists.includes(s))).toEqual([])
    expect(cfg.globals.map((g) => g.slug).filter((s) => !settings.includes(s))).toEqual([])
  })
})

describe('a check', () => {
  it('that hangs is over when its time is up: it writes nothing more, and what it opened is closed', async () => {
    plan.limit = 60
    let turns = 0, closed = 0, ended!: () => void
    const done = new Promise<void>((r) => { ended = r })
    const r = await check('slow', 'Slow', async ({ fail, note, stopped }) => {
      closeWithCheck({ close: () => { closed++ } })
      while (!stopped()) { turns++; note(`turn ${turns}`); await new Promise((go) => setTimeout(go, 5)) }
      fail('written too late'); note('written too late'); ended()
    })
    const then = turns
    expect(r.status).toBe('fail')
    expect(r.notes[0]).toContain('it was not finished after')
    await done
    expect(then).toBeGreaterThan(1)
    expect(turns - then, 'a loop ends with the turn it is in').toBeLessThan(2)
    expect(r.notes.join()).not.toContain('written too late')
    expect([closed, results.length]).toEqual([1, 1])
  })
  it('that breaks has failed, and the next one runs', async () => {
    const broken = await check('broken', 'Broken', async () => { throw new Error('no such page') })
    expect([broken.status, /The check itself stopped: Error: no such page/.test(broken.notes[0])]).toEqual(['fail', true])
    expect((await check('next', 'Next', ({ note }) => note('fine'))).status).toBe('pass')
  })
  it('that cannot run is listed as not run, and on GitHub has failed', async () => {
    vi.stubEnv('CI', '')
    expect((await check('no-tool', 'Without its tool', ({ skip }) => skip('It is not installed.'))).status).toBe('skipped')
    vi.stubEnv('CI', 'true')
    const there = await check('no-tool', 'Without its tool', ({ skip }) => skip('It is not installed.'))
    expect([there.status, there.notes[0]]).toEqual(['fail', 'FAIL: It did not run, and here everything has to: It is not installed.'])
  })
})

it('no command is waited for in one go once the stand-in for the storage is open, because it lies in the same program and could not answer', () => {
  for (const file of ['scripts/verify/index.ts', 'scripts/try.ts']) {
    const [, ...after] = readFileSync(file, 'utf8').split('await storageStandIn(')
    expect(after.length, file).toBeGreaterThan(0)
    expect([...after.join().matchAll(/\brun\('pnpm', \[([^\]]*)\]/g)].map((m) => m[1]).filter((command) => !command.includes("'audit'")), file).toEqual([])
  }
})

describe('the report', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'kirthi-report-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const says = (list: Result[]) => writeReport(dir, { target: 'x', when: 'x', node: 'x', commit: 'x' }, list, true)
  const good: Result = { id: 'a', title: 'A', status: 'pass', ms: 1, notes: [] }
  it('is no full verdict as long as something did not run, and tells what was left out from what has no place there', () => {
    apart('b', 'B', 'Not part of this run.')
    const elsewhere = results[0]
    expect(says([good])).toMatchObject({ ok: true, complete: true, leftOut: 0 })
    expect(says([good, elsewhere])).toMatchObject({ ok: true, complete: false, notRun: 1, leftOut: 0 })
    expect(readFileSync(path.join(dir, 'index.html'), 'utf8')).toContain('Nothing failed, but 1 check was not run here. This is not a full verdict.')
    expect(says([good, { ...good, id: 'c', status: 'skipped', reason: 'Left out with --skip.' }])).toMatchObject({ ok: true, complete: false, leftOut: 1 })
    expect(says([good, { ...good, id: 'd', status: 'fail' }])).toMatchObject({ ok: false, complete: false })
  })
})

describe('a run in parts', () => {
  const done = (id: string, status: Result['status'] = 'pass', more: Partial<Result> = {}): Result => ({ id, title: id, status, ms: 5, notes: status === 'fail' ? ['FAIL: broken'] : [], ...more })
  const there = (id: string) => done(id, 'skipped', { apart: true, reason: 'It runs beside this one.' })
  const part = (list: Result[], finished = true) => ({ summary: { finished }, results: list })
  const short = (list: Result[]) => list.map((r) => `${r.id} ${r.status}`)

  it('has every check in exactly one of them, and GitHub starts them all', () => {
    const named = Object.values(PARTS).flat(), known = ONLY_HERE.map(([id]) => id)
    expect(named.filter((id) => !known.includes(id)), 'only checks that need a site of their own are named').toEqual([])
    expect(new Set(named).size).toBe(named.length)
    expect([partOf('tests'), partOf('performance')]).toEqual(['code', 'site'])
    const run = readFileSync('.github/workflows/verify.yml', 'utf8')
    expect(run.match(/part: \[([^\]]+)\]/)?.[1].split(', ')).toEqual(Object.keys(PARTS))
    expect(run, 'what the host and the repository wait for is the one that joins them').toMatch(/^ {2}verify:\n(?:.*\n)*? {4}needs: part$/m)
  })
  it('leaves to the others what is theirs, and says so', async () => {
    plan.part = 'lists'
    let ran = ''
    for (const id of ['tests', 'template-piece', 'performance', 'build']) await check(id, id, () => { ran += id + ' ' })
    expect(ran, 'the build is needed everywhere').toBe('template-piece build ')
    expect(results.filter((r) => r.status === 'skipped').map((r) => [r.id, r.apart, /“(\w+)”/.exec(r.reason!)?.[1]])).toEqual([['tests', true, 'code'], ['performance', true, 'site']])
    // The pages of a full site are read by checks that belong to another part.
    expect((await aside(['crawl', 'security'], async () => { await check('crawl', 'c', () => {}); await check('security', 's', () => {}) })).map((r) => r.id)).toEqual(['crawl', 'security'])
    expect(plan.part).toBe('lists')
  })
  it('becomes one report, in which nothing is good that nobody has seen', () => {
    const one = part([done('build'), there('a'), done('b'), there('c')])
    expect(short(joined({ one, two: part([done('build', 'fail'), done('a'), there('b'), done('c', 'waiting')]) }))).toEqual(['build fail', 'a pass', 'b pass', 'c waiting'])
    // Run by none, and that is no check that has no place here.
    const missed = joined({ one, two: part([done('build'), there('a'), there('b'), done('c')]) })
    expect([short(missed), missed[1].apart]).toEqual([['build pass', 'a skipped', 'b pass', 'c pass'], undefined])
    // A machine that never came, and one that was stopped on the way.
    expect(joined({ one, two: null }).find((r) => r.status === 'fail')).toMatchObject({ id: 'engine', title: 'The part “two”', notes: ['FAIL: It has left no report.'] })
    const stopped = joined({ one, two: part([done('build'), done('a')], false) })
    expect([short(stopped), stopped[4].notes]).toEqual([['build pass', 'a pass', 'b pass', 'c skipped', 'engine fail'], ['FAIL: It stopped before its end.']])
    // What broke in one of them keeps its words, and the name of the part.
    expect(joined({ one, two: part([done('build', 'fail'), done('engine', 'fail', { title: 'The run' })]) }).at(-1)).toMatchObject({ id: 'engine', title: 'The run, in the part “two”', notes: ['FAIL: broken'] })
  })
})

describe('of a large site', () => {
  it('a few pages of every kind are read, and those of the first rank all', () => {
    expect(ofEachKind(['/', '/shop', '/shop/a', '/shop/b', '/shop/c', '/journal/a', '/contact'], 2)).toEqual(['/', '/shop', '/shop/a', '/shop/b', '/journal/a', '/contact'])
    expect(ofEachKind(['/shop/a', '/shop/b', '/shop/collections/x', '/shop/collections/y'], 1), 'a collection is not a piece').toEqual(['/shop/a', '/shop/collections/x'])
  })
  it('one page of every kind is measured first, and within some days every other one', () => {
    const own = ['/', '/shop', '/journal', '/contact'], house = ['/maison', '/heritage', '/faq', '/kochi', '/calicut', '/terms', '/privacy', '/brides', '/bespoke'], pieces = Array.from({ length: 20 }, (_, i) => `/shop/ring-${i}`), all = [...own, ...house, ...pieces]
    const { first, rest } = measuredFirst(all, 0)
    expect(first).toEqual([...own, '/shop/ring-0'])
    expect([...first, ...rest].sort()).toEqual([...all].sort())
    // Two more a night, or six: each has its turn, whatever the number of pages.
    for (const [many, nights] of [[2, 15], [6, 12]]) for (let n = 13; n < all.length; n++) {
      const some = all.slice(0, n), seen = new Set(Array.from({ length: nights }, (_, day) => measuredFirst(some, 20_000 + day).rest.slice(0, many)).flat())
      expect(measuredFirst(some, 0).rest.filter((p) => !seen.has(p)), `${many} a night of ${n} pages`).toEqual([])
    }
    expect(measuredFirst(['/', '/shop'], 5).rest).toEqual([])
  })
})

describe('a version that waits to go live', () => {
  const answers = (robots: string, status = 200) => vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(robots, { status, headers: status === 302 ? { location: 'https://vercel.com/sso-api' } : {} }))
  it('is known by its address, which only the host can give', () => {
    expect(['https://kirthi-abc123-team.vercel.app', 'https://kirthidiamonds.com', 'https://vercel.app.kirthidiamonds.com', 'https://notvercel.app'].map(trialAddress)).toEqual([true, false, false, false])
  })
  it('is measured by the name it gives itself', async () => {
    answers('User-Agent: *\nAllow: /\n\nSitemap: https://kirthidiamonds.com/sitemap.xml\n')
    expect(await ownAddress('https://kirthi-abc.vercel.app')).toBe('https://kirthidiamonds.com')
  })
  it('that cannot be judged says why, instead of counting as good', async () => {
    for (const [robots, status, says] of [['', 401, /locked by the host \(401\)/], ['', 302, /locked by the host \(302\)/], ['', 500, /\/robots\.txt says 500/], ['User-Agent: *\nDisallow: /\n', 200, /is a preview/]] as const) {
      vi.restoreAllMocks(); answers(robots, status)
      await expect(ownAddress('https://kirthi-abc.vercel.app')).rejects.toThrow(says)
    }
  })
  it('gets the key of the host with every question, and nobody else does', async () => {
    const plain = globalThis.fetch, asked: [string, Headers][] = []
    globalThis.fetch = (async (to: RequestInfo | URL, init?: RequestInit) => { asked.push([to instanceof Request ? to.url : String(to), new Headers(init?.headers ?? (to instanceof Request ? to.headers : undefined))]); return new Response('') }) as typeof fetch
    try {
      bringKey('https://waiting.vercel.app', 'the-key')
      await fetch('https://waiting.vercel.app/shop', { headers: { accept: 'text/html' } })
      await fetch(new URL('https://waiting.vercel.app/'))
      await fetch(new Request('https://waiting.vercel.app/x', { headers: { 'user-agent': 'GPTBot' } }))
      await fetch('https://github.com/house')
      await fetch('https://waiting.vercel.app.example.com/')
      expect(asked.map(([, h]) => h.get('x-vercel-protection-bypass'))).toEqual(['the-key', 'the-key', 'the-key', null, null])
      expect([asked[0][1].get('accept'), asked[2][1].get('user-agent')]).toEqual(['text/html', 'GPTBot'])
      const contexts: unknown[] = [], given: string[] = [], browser = withKey({ newContext: async (how?: unknown) => { contexts.push(how); return { addInitScript: async (s: string) => { given.push(s) } } } } as never) as unknown as { newContext: (how?: object) => Promise<void> }
      await browser.newContext(); await browser.newContext({ viewport: null, extraHTTPHeaders: { accept: 'x' } })
      expect(contexts).toEqual([{ extraHTTPHeaders: { 'x-vercel-protection-bypass': 'the-key' } }, { viewport: null, extraHTTPHeaders: { accept: 'x', 'x-vercel-protection-bypass': 'the-key' } }])
      // And each knows the helper into which the runner of the checks wraps the functions it hands to a page.
      expect(given).toEqual(Array(2).fill('globalThis.__name = (f) => f'))
    } finally { globalThis.fetch = plain; key.headers = {} }
  })
  it('is not marked down for keeping search engines away, and for everything else it is', () => {
    const refs = [{ id: 'is-crawlable', weight: 4 }, { id: 'title', weight: 1 }, { id: 'links', weight: 1 }, { id: 'by-hand', weight: 0 }, { id: 'not-asked', weight: 1 }]
    expect(without(refs, { 'is-crawlable': { score: 0 }, title: { score: 1 }, links: { score: 1 }, 'by-hand': { score: null }, 'not-asked': { score: null } }, 'is-crawlable')).toBe(1)
    expect(without(refs, { 'is-crawlable': { score: 0 }, title: { score: 0 }, links: { score: 1 } }, 'is-crawlable')).toBe(0.5)
  })
  it('says what a page falls short on, and where, but not what was not asked or does not count', () => {
    const l = {
      categories: { accessibility: { auditRefs: [{ id: 'target-size', weight: 7 }, { id: 'label', weight: 7 }, { id: 'by-hand', weight: 0 }, { id: 'not-asked', weight: 3 }] }, seo: { auditRefs: [{ id: 'title', weight: 1 }] }, performance: { auditRefs: [{ id: 'paint', weight: 10 }] } },
      audits: { 'target-size': { score: 0, details: { items: [{ node: { selector: '.parts li > a' } }, { node: { selector: 'x' } }] } }, label: { score: 1 }, 'by-hand': { score: 0 }, 'not-asked': { score: null }, title: { score: 0 }, paint: { score: 0.4 } },
    }
    expect(fallsShort(l, ['accessibility', 'seo'])).toEqual(['target-size (.parts li > a)', 'title'])
  })
})

it('what a browser writes into its console is a fault, but not that somebody has gone on before a page in advance had come', () => {
  const browser = new EventEmitter(), faults: string[] = []
  hear(browser as never, faults)
  const heard = () => faults.splice(0).length > 0, says = (text: string, type = 'error') => { browser.emit('console', { type: () => type, text: () => text }); return heard() }
  // Safari's engine hands it on as an error of the page, and Playwright tears it apart at its first colon.
  const breaks = (name: string, message: string) => { browser.emit('pageerror', Object.assign(new Error(message), { name })); return heard() }
  expect(breaks('Fetch API cannot load http', '/localhost:3210/?_rsc=-3IsQqJiZswB81r0 due to access control checks.')).toBe(false)
  expect(breaks('Fetch API cannot load http', '/localhost:3210/enquire due to access control checks.')).toBe(true)
  expect(breaks('TypeError', 'undefined is not an object')).toBe(true)
  expect(says('Fetch API cannot load https://house.test/journal?page=2&_rsc=gcPAk due to access control checks.')).toBe(false)
  expect(says('Fetch API cannot load https://house.test/enquire due to access control checks.')).toBe(true)
  expect(says('Failed to load resource: the server responded with a status of 500 () https://house.test/shop?_rsc=gcPAk')).toBe(true)
  expect(says('Hydration failed because the server rendered text did not match', 'warning')).toBe(true)
  expect(says('Something to know', 'info')).toBe(false)
})

it('what the nightly check tells the site is short, and says when there is no report', () => {
  const report = { summary: { passed: 2, failed: 1, waiting: 0, finished: true }, results: [{ id: 'a', title: 'A', status: 'pass', notes: ['fine'] }, { id: 'b', title: 'B', status: 'fail', notes: ['a note', `FAIL: ${'x'.repeat(900)}`, 'FAIL: second', 'FAIL: third'] }] }
  expect(result(report, 'https://house.test', 'https://github.com/r')).toEqual({ target: 'https://house.test', reportUrl: 'https://github.com/r', passed: 2, failed: 1, waiting: 0, finished: true, faults: [{ id: 'b', title: 'B', found: `${'x'.repeat(300)} (and 2 more)` }] })
  expect(result(null, 'https://house.test', '')).toMatchObject({ finished: false, faults: [] })
})
