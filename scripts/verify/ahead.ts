import fs from 'node:fs'
import type { Browser, Request } from '@playwright/test'

type Say = (m: string) => void
type Ways = readonly (readonly [from: string, to: string])[]

/** Pages that are worked out for every visitor on purpose. There is nothing to fetch of them before the tap. */
const FRESH = ['/contact', '/buy/[slug]', '/order/[token]', '/complaints', '/complaints/[number]']

/**
 * Next.js fetches the page behind a link in view only for kinds of pages of which it made one during the build, and says nothing
 * about the others. This compares what the site has with what the build wrote down.
 */
export function everyKindAhead(fail: Say, note: Say) {
  const read = (path: string) => JSON.parse(fs.readFileSync(path, 'utf8')) as Record<string, unknown>
  const pages = Object.entries(read('.next/app-path-routes-manifest.json') as Record<string, string>).filter(([file]) => file.startsWith('/(frontend)/') && file.endsWith('/page')).map(([, address]) => address)
  const known = read('.next/server/prefetch-hints.json'), kinds = pages.filter((p) => p.includes('['))
  if (kinds.length < 8) fail(`The build names only ${kinds.length} kinds of pages with an address of their own (${kinds.join(', ')}), so this check no longer reads it rightly`)
  for (const p of pages) if (!FRESH.includes(p) && !known[p]) fail(`Pages of the kind ${p} are not fetched before the tap: every tap on a link to one waits for the line. Make one of them in the build (src/lib/ahead.ts). If they are worked out for every visitor on purpose, name them in FRESH.`)
  note(`${kinds.length} kinds of pages with an address of their own can be fetched before the tap.`)
}

/**
 * The page behind a link that has been in view is there before anybody taps it. Tried by cutting the line before the tap: what
 * opens then had been fetched, and whole. The pages are opened on a phone, and nobody has asked for the page behind the link before.
 */
export async function opensAtOnce(browser: Browser, base: string, ways: Ways, fail: Say, note: Say) {
  const took: number[] = []
  for (const [from, to] of ways) {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true }), page = await context.newPage()
    const open = new Set<Request>(); let asked = 0
    page.on('request', (r) => { if (new URL(r.url()).pathname === to) { open.add(r); asked++ } })
    const ended = (r: Request) => { open.delete(r) }
    page.on('requestfinished', ended); page.on('requestfailed', ended)
    try {
      await page.goto(base + from, { waitUntil: 'load' })
      const link = page.locator(`:is(main, footer) a[href="${to}"]:visible`).first()
      if (!(await link.count())) { fail(`${from} has no link to ${to}, so nothing was tried`); continue }
      await link.scrollIntoViewIfNeeded()
      // Until everything asked for has come, or ten seconds have gone by.
      for (let quiet = 0, i = 0; quiet < 5 && i < 50; i++) { await page.waitForTimeout(200); quiet = asked && !open.size ? quiet + 1 : 0 }
      await context.setOffline(true)
      const before = Date.now()
      await link.tap()
      const there = await page.waitForFunction((to) => location.pathname === to && Boolean(document.querySelector('main h1')), to, { timeout: 4000, polling: 20 }).then(() => true, () => false)
      if (there) took.push(Date.now() - before)
      else fail(`${from}: ${to} was in view, and does not open when the line is gone at the tap (${asked ? `${asked} question${asked > 1 ? 's' : ''} about it had been asked` : 'nothing about it had been asked for'}). So a tap waits for the line.`)
    } finally { await context.close() }
  }
  if (took.length) note(`${took.length} page${took.length > 1 ? 's' : ''} opened with the line cut before the tap, after ${Math.min(...took)} to ${Math.max(...took)} ms.`)
}

/**
 * What a phone fetches before any tap on the page with the most links, counted when somebody has gone down all of it. The visitor pays
 * for it with data and shares the line between it and the photographs, so it may not grow unseen. `most` is in KB, as it goes over the line.
 */
export async function weighsAhead(browser: Browser, base: string, path: string, most: number, fail: Say, note: Say) {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true }), page = await context.newPage()
  const asked: Request[] = [], pages = new Map<string, number>()
  page.on('request', (r) => { if (r.headers()['next-router-prefetch']) asked.push(r) })
  try {
    await page.goto(base + path, { waitUntil: 'load' })
    // Step by step, so that every link is in view once.
    for (let y = 0, end = await page.evaluate(() => document.documentElement.scrollHeight); y < end; y += 400) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await page.waitForTimeout(150) }
    await page.waitForLoadState('networkidle')
    for (const r of asked) {
      const to = new URL(r.url()).pathname, s = await r.sizes().catch(() => null)
      pages.set(to, (pages.get(to) ?? 0) + (s ? s.responseBodySize + s.responseHeadersSize : 0))
    }
    const kb = (n: number) => Math.round(n / 1024), all = [...pages.values()].reduce((a, b) => a + b, 0), [heaviest, its] = [...pages].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
    if (!all) fail(`${path}: nothing was fetched before a tap, although its links were in view`)
    else if (all > most * 1024) fail(`${path}: a phone that goes down the whole page fetches ${kb(all)} KB of other pages before any tap, and may fetch ${most} KB. The heaviest is ${heaviest} with ${kb(its)} KB.`)
    note(`${path}: a phone that goes down the whole page fetches ${pages.size} other pages before any tap, ${kb(all)} KB in ${asked.length} questions, the heaviest ${heaviest} with ${kb(its)} KB.`)
  } finally { await context.close() }
}

/**
 * Back to a page that was left far down, as after a visit to WhatsApp: the phone may have thrown the tab away meanwhile and loads the
 * page in between anew. Then the page behind has to be fetched, and the browser, which puts a page where it was, moves the one before it instead.
 */
export async function whereItWasLeft(browser: Browser, base: string, ways: Ways, fail: Say, note: Say) {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true }), page = await context.newPage(), told: string[] = []
  const title = () => page.evaluate(() => document.querySelector('main h1')?.textContent ?? '')
  const until = async (is: () => Promise<boolean>) => { for (let i = 0; i < 80; i++) { if (await is()) return true; await page.waitForTimeout(100) } return false }
  try {
    for (const [from, to] of ways) for (const anew of [false, true]) {
      await page.goto(base + from, { waitUntil: 'load' })
      const link = page.locator(`main a[href="${to}"]`).first(), name = await title()
      if (!(await link.count())) { fail(`${from} has no link to ${to}, so nothing was tried`); break }
      await link.evaluate((a) => a.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await page.waitForTimeout(400)
      const left = await page.evaluate(() => Math.round(scrollY))
      if (left < 300) { fail(`${from} was left ${left} px down, too near the top to tell anything`); break }
      await link.tap()
      if (!(await until(async () => new URL(page.url()).pathname === to && (await title()) !== name))) { fail(`a tap in ${from} does not lead to ${to}`); break }
      await page.waitForTimeout(600)
      if (anew) { await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(600) }
      // In every frame from now on: which page is it, and how far down does it stand?
      await page.evaluate((name) => {
        const seen: number[] = ((window as unknown as { seen: number[] }).seen = [])
        const look = () => { if (document.querySelector('main h1')?.textContent === name) seen.push(Math.round(scrollY)); if (seen.length < 40) requestAnimationFrame(look) }
        requestAnimationFrame(look); history.back()
      }, name)
      const there = await until(() => page.evaluate(() => (window as unknown as { seen?: number[] }).seen?.length === 40)), what = `the way back from ${to}${anew ? ', which had been loaded anew,' : ''}`
      if (!there) { fail(`${what} does not bring ${from}`); continue }
      const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen), last = seen[39], wrong = seen.filter((y) => Math.abs(y - left) > 2).length
      if (Math.abs(last - left) > 2) fail(`${what} brings ${from} ${last} px down. It was left ${left} px down.`)
      else if (wrong) fail(`${what} brings ${from} ${left} px down, where it was left, but it stood elsewhere first (${seen.slice(0, wrong + 1).join(', ')} px).`)
      told.push(`${from} at ${left} px`)
    }
    note(`The way back to a page left far down was tried ${told.length} times, at once and after the page in between had been loaded anew: ${[...new Set(told)].join(', ')}.`)
  } finally { await context.close() }
}
