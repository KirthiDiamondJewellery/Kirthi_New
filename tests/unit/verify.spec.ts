import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import { addressChecks } from '../../scripts/verify/addresses'
import { apart, check, closeWithCheck, plan, results, type Result } from '../../scripts/verify/lib'
import { MARKERS, ONLY_HERE } from '../../scripts/verify/onlyHere'
import { writeReport } from '../../scripts/verify/report'
import { doors, ofEachKind, photographed, secretNames, siteChecks } from '../../scripts/verify/site'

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

it('of a large site a few pages of every kind are read, and those of the first rank all', () => {
  expect(ofEachKind(['/', '/shop', '/shop/a', '/shop/b', '/shop/c', '/journal/a', '/contact'], 2)).toEqual(['/', '/shop', '/shop/a', '/shop/b', '/journal/a', '/contact'])
})
