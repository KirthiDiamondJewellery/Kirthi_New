import { spawn, spawnSync } from 'node:child_process'
import { chromium } from '@playwright/test'

export type Status = 'pass' | 'fail' | 'waiting' | 'skipped'
export type Result = { id: string; title: string; status: Status; ms: number; notes: string[]; reason?: string }

export const results: Result[] = []

/**
 * Chromium for the checks. The small build used on GitHub rounds the width of every letter unless it is told not to:
 * lines then break in other places than on a full Chromium, and no picture can be compared with its baseline.
 * It also shows a page before its large photographs are drawn, which is good for a reader and wrong in a screenshot:
 * of 96 heavy photographs 10 were missing. With checker imaging switched off, none.
 */
export const openChromium = () => chromium.launch({ args: ['--font-render-hinting=none', '--disable-checker-imaging'] })

/** One check that hangs must not take the others with it. The longest takes about seven minutes. */
const LIMIT = 15 * 60_000

/**
 * Runs one check. A check passes unless it reports a failure.
 * "waiting" means it cannot run until something outside the code exists (an asset from the owner, a later phase);
 * it is listed plainly and never counted as a pass.
 */
export async function check(id: string, title: string, fn: (c: { fail: (m: string) => void; note: (m: string) => void; wait: (m: string) => void; skip: (m: string) => void }) => Promise<void> | void) {
  const r: Result = { id, title, status: 'pass', ms: 0, notes: [] }
  const t = Date.now()
  const failures: string[] = []
  let clock: NodeJS.Timeout | undefined
  try {
    await Promise.race([
      fn({
        fail: (m) => failures.push(m),
        note: (m) => r.notes.push(m),
        wait: (m) => { if (r.status === 'pass') r.status = 'waiting'; r.reason = m },
        skip: (m) => { r.status = 'skipped'; r.reason = m },
      }),
      new Promise((_, stop) => { clock = setTimeout(() => stop(new Error(`it was not finished after ${LIMIT / 60_000} minutes`)), LIMIT) }),
    ])
  } catch (e) {
    failures.push(`The check itself stopped: ${(e as Error).stack ?? e}`)
  } finally { clearTimeout(clock) }
  if (failures.length) { r.status = 'fail'; r.notes.unshift(...failures.map((f) => 'FAIL: ' + f)) }
  r.ms = Date.now() - t
  results.push(r)
  const mark = { pass: '✓', fail: '✗', waiting: '…', skipped: '–' }[r.status]
  console.log(`${mark} ${title} (${(r.ms / 1000).toFixed(1)}s)${r.reason ? ' — ' + r.reason : ''}`)
  for (const n of r.notes.filter((n) => n.startsWith('FAIL')).slice(0, 12)) console.log('    ' + n.slice(0, 600))
  return r
}

export function run(cmd: string, args: string[], env: Record<string, string> = {}) {
  const p = spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 })
  return { ok: p.status === 0, out: ((p.stdout ?? '') + (p.stderr ?? '')).trim() }
}
export const tail = (s: string, n = 25) => s.split('\n').slice(-n).join('\n')

export async function startServer(port: number, env: Record<string, string>) {
  const child = spawn('pnpm', ['exec', 'next', 'start', '-p', String(port)], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`http://localhost:${port}/robots.txt`)).ok) break } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500))
    if (i === 79) throw new Error('The server did not start:\n' + tail(log))
  }
  return { log: () => log, stop: () => { try { process.kill(-child.pid!, 'SIGTERM') } catch { /* already gone */ } } }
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
