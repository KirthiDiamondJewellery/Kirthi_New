import { execFile, spawn, spawnSync } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium, type Browser, type Page } from '@playwright/test'
import { partOf } from './parts'

export type Status = 'pass' | 'fail' | 'waiting' | 'skipped'
/** "apart" marks a check that has no place in this kind of run. It is listed like the others that did not run, but nobody has left it out. */
export type Result = { id: string; title: string; status: Status; ms: number; notes: string[]; reason?: string; apart?: true }

export const results: Result[] = []

/**
 * What this run leaves out or is limited to, set from the command line; what happens after each check; and how long one may
 * take. A check that hangs must not take the others with it. The longest takes about ten minutes on GitHub's machines.
 */
export const plan = { part: null as string | null, skip: new Set<string>(), only: null as Set<string> | null, after: () => {}, limit: 15 * 60_000 }
/** The other checks stand on these, so they always run. "engine" is the run itself. */
export const NEEDED = ['build', 'first-account', 'crawl', 'engine']

/**
 * Chromium for the checks. The small build used on GitHub rounds the width of every letter unless it is told not to:
 * lines then break in other places than on a full Chromium, and no picture can be compared with its baseline.
 * It also shows a page before its large photographs are drawn, which is good for a reader and wrong in a screenshot:
 * of 96 heavy photographs 10 were missing. With checker imaging switched off, none.
 */
export const openChromium = async () => withKey(closeWithCheck(await chromium.launch({ args: ['--font-render-hinting=none', '--disable-checker-imaging'] })))

/**
 * The host locks the addresses of single deployments, and opens them to whoever brings this key. Everything the checks ask
 * of the site they look at carries it: their own calls, the browsers and Lighthouse. The host also offers a cookie for this;
 * it comes with a redirect of its own, in which the answers the checks wait for would be lost.
 */
export const key: { headers: Record<string, string> } = { headers: {} }
export function bringKey(site: string, value: string) {
  key.headers = { 'x-vercel-protection-bypass': value }
  const plain = globalThis.fetch, own = new URL(site).origin
  globalThis.fetch = (input, init) => {
    const to = input instanceof Request ? input : null
    if (new URL(to ? to.url : String(input)).origin !== own) return plain(input, init)
    return plain(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers ?? to?.headers)), ...key.headers } })
  }
}
/**
 * A browser that brings the key wherever it goes. No page of the site loads anything from elsewhere, so it goes nowhere else.
 * It also knows the helper into which the runner of these files wraps every function with a name, those handed to a page too:
 * without it a check would stop there instead of saying what it saw.
 */
export function withKey<B extends Browser>(browser: B): B {
  const make = browser.newContext.bind(browser)
  browser.newContext = async (how) => {
    const context = await make({ ...how, extraHTTPHeaders: { ...how?.extraHTTPHeaders, ...key.headers } })
    await context.addInitScript('globalThis.__name = (f) => f')
    return context
  }
  return browser
}

/** What a check has opened is closed with it, whether it came to its end, stopped half way or ran out of time. A browser left over takes its share of the machine from every check after it. */
const opened: (() => unknown)[] = []
export function closeWithCheck<T extends { close: () => unknown }>(thing: T): T { opened.push(() => thing.close()); return thing }

/** What a check is given. "stopped" turns true when its time is up: a loop over pages asks it, and ends there. */
export type Say = { fail: (m: string) => void; note: (m: string) => void; wait: (m: string) => void; skip: (m: string) => void; stopped: () => boolean }

/** Enters a check that has no place in this kind of run, so that the report never looks complete without it. */
export function apart(id: string, title: string, why: string): Result {
  const r: Result = { id, title, status: 'skipped', ms: 0, notes: [], reason: why, apart: true }
  results.push(r); plan.after()
  return r
}

/**
 * Runs one check. A check passes unless it reports a failure.
 * "waiting" means it cannot run until something outside the code exists (an asset from the owner, a later phase);
 * "skipped" that this machine lacks something, or that it was left out on the command line. Both are listed plainly
 * and never counted as a pass. On GitHub everything has to run, so there a check that cannot run has failed.
 */
export async function check(id: string, title: string, fn: (c: Say) => Promise<void> | void, limit = plan.limit) {
  if (plan.part && partOf(id) !== plan.part && !NEEDED.includes(id)) return apart(id, title, `It runs beside this one, in the part “${partOf(id)}”.`)
  const r: Result = { id, title, status: 'pass', ms: 0, notes: [] }
  const out = plan.skip.has(id) ? 'Left out with --skip.' : plan.only && !plan.only.has(id) && !NEEDED.includes(id) ? 'Left out with --only.' : null
  if (out) { r.status = 'skipped'; r.reason = out; results.push(r); return r }
  const t = Date.now(), before = opened.length
  const failures: string[] = []
  let clock: NodeJS.Timeout | undefined, over = false
  // Once the check is over, nothing more is written into its result: not by a loop that has not noticed yet.
  const saying = (f: (m: string) => void) => (m: string) => { if (!over) f(m) }
  const work = (async () => fn({
    fail: saying((m) => failures.push(m)),
    note: saying((m) => r.notes.push(m)),
    wait: saying((m) => { if (r.status === 'pass') r.status = 'waiting'; r.reason = m }),
    skip: saying((m) => { if (process.env.CI) failures.push('It did not run, and here everything has to: ' + m); else { r.status = 'skipped'; r.reason = m } }),
    stopped: () => over,
  }))()
  work.catch(() => {}) // after the limit nobody waits for it any more
  try {
    await Promise.race([work, new Promise((_, stop) => { clock = setTimeout(() => stop(new Error(`it was not finished after ${limit / 60_000} minutes`)), limit) })])
  } catch (e) {
    failures.push(`The check itself stopped: ${(e as Error).stack ?? e}`)
  } finally {
    clearTimeout(clock)
    over = true
    for (const close of opened.splice(before).reverse()) await Promise.race([Promise.resolve().then(close).catch(() => {}), sleep(5000)])
  }
  if (failures.length) { r.status = 'fail'; r.notes.unshift(...failures.map((f) => 'FAIL: ' + f)) }
  r.ms = Date.now() - t
  results.push(r)
  const mark = { pass: '✓', fail: '✗', waiting: '…', skipped: '–' }[r.status]
  console.log(`${mark} ${title} (${(r.ms / 1000).toFixed(1)}s)${r.reason ? ' — ' + r.reason : ''}`)
  for (const n of r.notes.filter((n) => n.startsWith('FAIL')).slice(0, 12)) console.log('    ' + n.slice(0, 600))
  plan.after()
  return r
}

/** Runs checks and gives back what they found without putting it into the report: for the test of the checks themselves. */
export async function aside(only: string[], fn: () => Promise<unknown>) {
  const before = { part: plan.part, only: plan.only, after: plan.after }, kept = results.splice(0), log = console.log
  plan.part = null; plan.only = new Set(only); plan.after = () => {}; console.log = () => {}
  try { await fn(); return results.filter((r) => r.status !== 'skipped') } finally { results.splice(0); results.push(...kept); Object.assign(plan, before); console.log = log }
}

/** The system's own "timeout" also stops whatever the command has started. Node alone would leave that running. */
const stopper = spawnSync('timeout', ['--version']).status === 0

/** A command that hangs is stopped: while it runs nothing else can happen, so no other limit could catch it. */
export function run(cmd: string, args: string[], env: Record<string, string> = {}, minutes = 12) {
  const how = { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 } as const
  const p = stopper ? spawnSync('timeout', ['-k', '10', `${minutes * 60}`, cmd, ...args], how) : spawnSync(cmd, args, { ...how, timeout: minutes * 60_000, killSignal: 'SIGKILL' })
  const late = p.status === 124 || p.status === 137 || (p.error as { code?: string } | undefined)?.code === 'ETIMEDOUT'
  return { ok: p.status === 0, out: ((p.stdout ?? '') + (p.stderr ?? '')).trim() + (late ? `\n${cmd} ${args.join(' ')} was stopped: it had not finished after ${minutes} minutes.` : '') }
}
/**
 * The same while this program goes on: for a command that speaks to it, because the stand-in for the storage lies here, and
 * for every command beside a running server. After a long wait in which nothing could happen, the next question would go out
 * on a connection the server has closed meanwhile, and fail.
 */
export const runBeside = (cmd: string, args: string[], env: Record<string, string> = {}, minutes = 12) => new Promise<ReturnType<typeof run>>((done) => {
  const [first, ...rest] = [...(stopper ? ['timeout', '-k', '10', `${minutes * 60}`] : []), cmd, ...args]
  execFile(first, rest, { env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024, timeout: (minutes + 1) * 60_000, killSignal: 'SIGKILL' }, (e, stdout, stderr) =>
    done({ ok: !e, out: (stdout + stderr).trim() + (e?.code === 124 || e?.killed ? `\n${cmd} ${args.join(' ')} was stopped: it had not finished after ${minutes} minutes.` : '') }))
})
export const tail = (s: string, n = 25) => s.split('\n').slice(-n).join('\n')

export async function startServer(port: number, env: Record<string, string>) {
  // What the server says goes into a file. Through a pipe it would hang on this program: once that is gone, every line it
  // cannot write is an error of its own, and it does nothing but report those.
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'kirthi-server-')), 'log.txt'), out = openSync(file, 'a')
  const child = spawn('pnpm', ['exec', 'next', 'start', '-p', String(port)], { env: { ...process.env, ...env }, stdio: ['ignore', out, out], detached: true })
  closeSync(out)
  const log = () => { try { return readFileSync(file, 'utf8') } catch { return '' } }
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`http://localhost:${port}/robots.txt`)).ok) break } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500))
    if (i === 79) throw new Error('The server did not start:\n' + tail(log()))
  }
  return { log, stop: () => { try { process.kill(-child.pid!, 'SIGTERM') } catch { /* already gone */ } rmSync(path.dirname(file), { recursive: true, force: true }) } }
}

/** What Safari's engine says of a page that it was fetching in advance when somebody went on. Nobody sees it. Whether such pages come is asked in ahead.ts. */
const GONE_ON = /^Fetch API cannot load .*[?&]_rsc=\S+ due to access control checks/
/** Whether an error of a page is one that somebody would notice. */
export const isBreak = (e: Error) => !GONE_ON.test(String(e))
/** Whether what a browser writes into its console is a fault of the page. */
const isFault = (m: { type(): string; text(): string }) => (m.type() === 'error' || /hydrat/i.test(m.text())) && !GONE_ON.test(m.text())
/** Collects every fault that a page speaks of. What Safari's engine writes in red comes as an error of the page, not as a line of its console. */
export function hear(page: Pick<Page, 'on'>, faults: string[]) {
  page.on('console', (m) => { if (isFault(m)) faults.push(m.text()) })
  page.on('pageerror', (e) => { if (isBreak(e)) faults.push(String(e)) })
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
export async function until<T>(fn: () => Promise<T | null | undefined | false>, ms: number, every = 1500): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) return null
    await sleep(every)
  }
}
