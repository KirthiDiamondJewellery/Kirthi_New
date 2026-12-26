import fs from 'node:fs'
import type { Browser, Request } from '@playwright/test'

type Say = (m: string) => void

/**
 * Next.js fetches the page behind a link in view only for kinds of pages of which it made one during the build, and says nothing
 * about the others. This compares what the site has with what the build wrote down.
 */
export function everyKindAhead(fail: Say, note: Say) {
  const read = (path: string) => JSON.parse(fs.readFileSync(path, 'utf8')) as Record<string, unknown>
  const pages = Object.entries(read('.next/app-path-routes-manifest.json') as Record<string, string>).filter(([file]) => file.startsWith('/(frontend)/') && file.endsWith('/page')).map(([, address]) => address)
  const known = read('.next/server/prefetch-hints.json'), kinds = pages.filter((p) => p.includes('['))
  if (kinds.length < 8) fail(`The build names only ${kinds.length} kinds of pages with an address of their own (${kinds.join(', ')}), so this check no longer reads it rightly`)
  // Worked out afresh for every visitor, so there is nothing to fetch in advance.
  for (const p of pages) if (p !== '/contact' && !known[p]) fail(`Pages of the kind ${p} are not fetched before the tap: every tap on a link to one waits for the line. Make one of them in the build (src/lib/ahead.ts).`)
  note(`${kinds.length} kinds of pages with an address of their own can be fetched before the tap.`)
}

/**
 * The page behind a link that has been in view is there before anybody taps it. Tried by cutting the line before the tap: what
 * opens then had been fetched, and whole. The pages are opened on a phone, and nobody has asked for the page behind the link before.
 */
export async function opensAtOnce(browser: Browser, base: string, ways: readonly (readonly [from: string, to: string])[], fail: Say, note: Say) {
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
