import fs from 'node:fs'
import { webkit, type Browser, type Page } from '@playwright/test'
import { closeWithCheck, withKey } from './lib'
import { WIDTHS } from './site'

type Say = (m: string) => void
/** What is tried by tapping from page to page, in whichever engine. */
export type ByTap = (browser: Browser, fail: Say, note: Say) => Promise<void>

/** Safari's engine is not on every machine. The caller says so in its report instead of passing in silence. */
export const hasWebKit = () => fs.existsSync(webkit.executablePath())

/**
 * The page templates in the engine of Safari, which every browser on an iPhone uses.
 * Each page is opened at every width; what a visitor does with a finger on a piece page is done once on a phone, and so is `byTap`,
 * the ways from page to page.
 */
export async function templatesInWebKit(base: string, paths: string[], piece: string | null, look: (page: Page, path: string, width: number, fail: Say) => Promise<void>, fail: Say, note: Say, byTap: ByTap) {
  if (!hasWebKit()) return (process.env.CI ? fail : note)('Safari’s engine is not installed on this machine, so these pages were not opened in it.')
  const say = (m: string) => fail('WebKit: ' + m)
  const browser = withKey(closeWithCheck(await webkit.launch()))
  try {
    for (const width of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1024 })
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('console', (m) => { if (m.type() === 'error' || /hydrat/i.test(m.text())) errors.push(m.text()) })
      page.on('pageerror', (e) => errors.push(String(e)))
      for (const path of paths) {
        errors.length = 0
        await page.goto(base + path, { waitUntil: 'load' })
        await page.waitForTimeout(300)
        await look(page, path, width, say)
        if (errors.length) say(`${path} @${width}: ${errors.slice(0, 2).join(' | ')}`)
      }
      await ctx.close()
    }
    if (piece) await pieceByHand(await (await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true })).newPage(), base + piece, say)
    await byTap(browser, say, (m) => note('WebKit: ' + m))
    note(`WebKit: ${paths.length} page(s) at ${WIDTHS.join(', ')} px${piece ? '; on a phone the gallery, the viewer, the compare slider and the enquiry sheet were used by touch' : ''}.`)
  } finally { await browser.close() }
}

const box = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height, vw: innerWidth, vh: innerHeight } })
const open = (page: Page, id: string) => page.evaluate((id) => (document.getElementById(id) as HTMLDialogElement).open, id)

async function pieceByHand(page: Page, url: string, fail: Say) {
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(400)

  // The gallery moves to the second picture and says so.
  await page.locator('.gallery-track').evaluate((t) => t.scrollTo({ left: t.clientWidth, behavior: 'instant' as ScrollBehavior }))
  await page.waitForTimeout(400)
  const shown = await page.locator('.gallery-track').evaluate((t) => ({ at: t.scrollLeft / t.clientWidth, count: t.parentElement?.querySelector('[data-count]')?.textContent }))
  if (Math.abs(shown.at - 1) > 0.05 || shown.count !== '2') fail(`the gallery rests at ${shown.at.toFixed(2)} pictures and counts “${shown.count}” after moving to the second`)
  await page.locator('.gallery-track').evaluate((t) => t.scrollTo({ left: 0, behavior: 'instant' as ScrollBehavior }))
  await page.waitForTimeout(300)

  // The viewer opens on a tap, fills the screen, zooms on a double tap and closes.
  await page.locator('.gallery-track [data-zoom]').first().tap()
  await page.waitForTimeout(600)
  if (!(await open(page, 'viewer'))) fail('the picture viewer did not open on a tap')
  else {
    const v = await box(page, '#viewer .panel')
    if (v.top < -1 || v.left < -1 || v.width < v.vw - 1 || v.height < v.vh - 1) fail(`the picture viewer does not fill the screen: ${JSON.stringify(v)}`)
    const stage = await box(page, '.viewer-stage'), x = (stage.left + stage.right) / 2, y = (stage.top + stage.bottom) / 2
    await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y)
    await page.waitForTimeout(400)
    if ((await page.locator('.viewer-zoom').innerText()) === '100%') fail('the viewer did not zoom on a double tap')
    await page.locator('#viewer [data-close]').first().tap()
    await page.waitForTimeout(700)
    if (await open(page, 'viewer')) fail('the picture viewer did not close')
  }

  // The compare slider follows its handle.
  const split = () => page.locator('.compare').evaluate((c) => getComputedStyle(c).getPropertyValue('--split'))
  const before = await split()
  await page.locator('.compare input').evaluate((r: HTMLInputElement) => { r.value = '20'; r.dispatchEvent(new Event('input', { bubbles: true })) })
  if ((await split()) === before) fail('the sketch-to-piece slider does not move')

  // The enquiry sheet comes to rest at the bottom edge, whole and in reach, knows the piece, and closes.
  await page.locator('main [data-open="enquire"]').first().tap()
  await page.waitForTimeout(900)
  if (!(await open(page, 'enquire'))) return fail('the enquiry sheet did not open')
  const s = await box(page, '#enquire .panel')
  if (Math.abs(s.bottom - s.vh) > 1.5 || s.top < 0 || s.left < -1 || s.right > s.vw + 1) fail(`the enquiry sheet does not rest on the bottom edge: ${JSON.stringify(s)}`)
  if (!((await page.locator('#enquire [data-context-out]').textContent()) ?? '').trim()) fail('the enquiry sheet does not name the piece')
  // Safari enlarges the whole page when a field has letters smaller than 16 px.
  const small = await page.locator('#enquire input:not([type=hidden]):not([type=checkbox]), #enquire textarea, #enquire select').evaluateAll((f) => f.filter((e) => e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => (e as HTMLInputElement).name))
  if (small.length) fail(`the page would be enlarged when these fields are tapped, their letters are under 16 px: ${small.join(', ')}`)
  await page.locator('#enquire [data-close]').first().tap()
  await page.waitForTimeout(800)
  if (await open(page, 'enquire')) fail('the enquiry sheet did not close')
}
