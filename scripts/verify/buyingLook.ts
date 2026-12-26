import { mkdirSync } from 'node:fs'
import type { Page } from '@playwright/test'
import sharp from 'sharp'
import { aShop, KEYS } from './buying'
import { check, openChromium } from './lib'
import { whole } from './pictures'

/** Throwaway: a picture of every page and every state of the buyer's pages, to be looked at by somebody. */
export async function buyingLook(base: string, admin: { email: string; password: string }, env: Record<string, string>) {
  await check('buying-look', 'A picture of every page and every state', async ({ note, fail }) => {
    mkdirSync('verify-report/screens', { recursive: true })
    const { rows, open, gone } = await aShop(base, admin, env), site = await open(KEYS), browser = await openChromium()
    const at = (name: string) => rows.orders.find((o) => o.name === name)!.path, form = (name: string) => rows.pieces[name].replace('/shop/', '/buy/')
    const pages: [string, string][] = [
      ...['ready', 'to-order', 'dear', 'enquiry', 'bare', 'long-name', 'held', 'sold', 'waiting'].filter((n) => rows.pieces[n]).flatMap((n): [string, string][] => [[`piece-${n}`, rows.pieces[n]], [`buy-${n}`, form(n)]]),
      ['buy-change', `${form('ready')}?from=${at('waiting').slice(7)}`], ['buy-again', `${form('ready')}?from=${at('paid').slice(7)}`],
      ...rows.orders.map((o): [string, string] => [`order-${o.name}`, o.path]), ['order-nobody', `/order/${'a'.repeat(40)}`],
      ['complaints', '/complaints'], ['seller', '/who-you-buy-from'], ['shop', '/shop'], ['contact', '/contact'],
    ]
    const keep = async (page: Page, name: string) => { await page.evaluate(() => window.scrollTo(0, 0)); await sharp(await whole(page)).jpeg({ quality: 82 }).toFile(`verify-report/screens/look-${name}.jpg`) }
    await Promise.all([390, 1440].map(async (width) => {
      const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 1024, isMobile: width < 768 }), page = await context.newPage()
      for (const [name, path] of pages) try {
        await page.goto(site + path, { waitUntil: 'load' }); await page.waitForTimeout(200); await keep(page, `${name}-${width}`)
        if (await page.locator('main details').count() && /^(order-(waiting|paid|delivered|being-made|returning|on-its-way|collected|unknown|transfer|returned)$|piece-ready)/.test(name)) { await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => { (d as HTMLDetailsElement).open = true })); await keep(page, `${name}-open-${width}`) }
      } catch (e) { fail(`${name} @${width}: ${String(e).slice(0, 300)}`) }
      for (const n of ['ready', 'to-order']) {
        await page.goto(site + form(n), { waitUntil: 'load' }); await page.waitForTimeout(3300)
        const courier = page.locator('[name=delivery][value=courier]'); if (await courier.count()) await courier.check()
        await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(2500); await keep(page, `buy-${n}-errors-${width}`)
      }
      await page.goto(`${site}/complaints`); await page.locator('main form button').click(); await page.waitForTimeout(2000); await keep(page, `complaints-errors-${width}`)
      for (const [field, value] of [['name', 'Test Buyer'], ['email', 'buyer@test.invalid'], ['text', 'The clasp of the ring opens by itself.']]) await page.fill(`main [name=${field}]`, value)
      await page.waitForTimeout(3300); await page.locator('main form button').click(); await page.waitForTimeout(2500); await keep(page, `complaints-recorded-${width}`)
      const number = (await page.locator('#now').innerText()).match(/number ([A-Z0-9]{10})\b/)?.[1]
      if (number) { await page.goto(`${site}/complaints/${number}`); await keep(page, `complaint-number-${width}`) } else fail('no number')
      await context.close()
    }))
    // 320 px, letters twice as large at 390, and dark.
    const some = ['piece-ready', 'buy-ready', 'buy-dear', 'order-waiting', 'order-paid', 'order-paid-pan', 'order-delivered', 'order-transfer', 'order-on-its-way-other', 'complaints', 'seller']
    for (const [kind, more, big] of [['320', { viewport: { width: 320, height: 640 } }, false], ['large', { viewport: { width: 390, height: 844 } }, true]] as const) {
      const context = await browser.newContext(more), page = await context.newPage()
      for (const name of some) { await page.goto(site + pages.find(([n]) => n === name)![1], { waitUntil: 'load' }); if (big) await page.evaluate(() => { const all = [...document.querySelectorAll<HTMLElement>('body *')], sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize)); all.forEach((e, i) => { e.style.fontSize = `${sizes[i] * 2}px` }) }); await keep(page, `${kind}-${name}`) }
      await context.close()
    }
    await browser.close(); await gone(); note(`${pages.length} pages`)
  })
}
