import { chromium, type Page } from '@playwright/test'
import { withKey } from './lib'

type Say = (m: string) => void
const open = (page: Page) => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.id).join(', '))
const inside = (page: Page, id: string) => page.evaluate((id) => document.activeElement?.closest('dialog')?.id === id, id)
/** Waits for what should be open, as long as a movement may take. */
const until = async (page: Page, want: string) => { for (let i = 0; i < 16; i++) { if ((await open(page)) === want) return true; await page.waitForTimeout(100) } return false }

/** The menu and the enquiry sheet, used with nothing but a keyboard. */
export async function menuByKeys(page: Page, url: string, fail: Say) {
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(400)
  const button = page.locator('header [data-open="menu"]')
  for (const key of ['Space', 'Enter']) {
    await button.focus()
    await page.keyboard.press(key)
    if (!(await until(page, 'menu'))) { fail(`the menu does not open on ${key}, although it is announced as a button`); continue }
    if ((await page.evaluate(() => scrollY)) > 0) fail(`${key} on the Menu button also moves the page`)
    await page.keyboard.press('Escape')
    if (!(await until(page, ''))) fail(`the menu that ${key} opened does not close on Escape`)
    if (!(await button.evaluate((b) => b === document.activeElement))) fail('after the menu closes, the keyboard does not return to the Menu button')
  }
  // From the menu to the enquiry sheet: the sheet takes the menu's place instead of lying on top of it.
  await button.focus()
  await page.keyboard.press('Enter')
  await until(page, 'menu')
  await page.locator('#menu [data-open="enquire"]').focus()
  await page.keyboard.press('Enter')
  if (!(await until(page, 'enquire'))) fail(`“Request a consultation” in the menu leaves this open: ${(await open(page)) || 'nothing'}`)
  if (!(await inside(page, 'enquire'))) fail('the keyboard is not in the enquiry sheet after it opens from the menu')
  await page.keyboard.press('Escape')
  if (!(await until(page, ''))) fail(`after Escape in the enquiry sheet this is still open: ${await open(page)}`)
  if (await page.evaluate(() => !document.activeElement || document.activeElement === document.body)) fail('after the enquiry sheet closes, the keyboard has lost its place on the page')
}

/** What lies open when the visitor goes back does not stay on top of the page before. */
export async function backCloses(page: Page, base: string, fail: Say) {
  await page.goto(base + '/shop', { waitUntil: 'load' })
  await page.locator('footer a[href="/journal"], dialog.menu a[href="/journal"]').first().evaluate((a: HTMLAnchorElement) => a.click())
  await page.waitForURL('**/journal')
  await page.locator('.dock [data-open="enquire"]:visible').first().click()
  if (!(await until(page, 'enquire'))) return fail('the enquiry sheet did not open')
  await page.evaluate(() => history.back())
  await page.waitForURL('**/shop')
  if (!(await until(page, ''))) fail(`after going back this still lies open on the page before: ${await open(page)}`)
}

/** On a computer whose scrollbar takes room of its own, opening a window must not push the page sideways. */
export async function noJump(base: string, fail: Say) {
  const browser = withKey(await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] }))
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
    await page.goto(base + '/shop', { waitUntil: 'load' })
    await page.waitForTimeout(400)
    const place = () => page.evaluate(() => Object.fromEntries([['the page', 'main'], ['the Menu button', '.bar.top [data-open="menu"]'], ['the button for enquiries', '.dock .btn']].map(([name, at]) => { const r = document.querySelector(at)!.getBoundingClientRect(); return [name, [r.left, r.width]] })))
    if (await page.evaluate(() => innerWidth - document.documentElement.clientWidth) < 5) return fail('This browser shows no scrollbar that takes room, so the test says nothing')
    const before = await place()
    for (const id of ['menu', 'enquire']) {
      await page.locator(`[data-open="${id}"]:visible`).first().click()
      if (!(await until(page, id))) { fail(`“${id}” did not open`); continue }
      for (const [name, [left, width]] of Object.entries(await place())) {
        const moved = Math.max(Math.abs(left - before[name][0]), Math.abs(width - before[name][1]))
        if (moved > 0.5) fail(`where the scrollbar takes room, opening “${id}” moves ${name} by ${moved.toFixed(0)} px`)
      }
      await page.keyboard.press('Escape')
      await until(page, '')
    }
  } finally { await browser.close() }
}

/** The picture viewer of a piece, used with nothing but a keyboard. */
export async function viewerByKeys(page: Page, url: string, fail: Say) {
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(400)
  const picture = page.locator('main [data-zoom]').first()
  const state = () => page.evaluate(() => ({ zoom: document.querySelector('.viewer-zoom')?.textContent ?? '', at: getComputedStyle(document.querySelector('.viewer-img')!).transform }))
  await picture.focus()
  await page.keyboard.press('Enter')
  if (!(await until(page, 'viewer'))) return fail('the picture viewer does not open with the keyboard')
  const first = await state()
  await page.keyboard.press('+'); await page.keyboard.press('+')
  await page.waitForTimeout(350)
  const near = await state()
  if (near.zoom === first.zoom) fail('“+” does not bring a picture nearer')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(350)
  if ((await state()).at === near.at) fail('the arrow keys do not move an enlarged picture')
  await page.keyboard.press('-')
  await page.waitForTimeout(350)
  if ((await state()).zoom === near.zoom) fail('“-” does not take a picture further away')
  await page.keyboard.press('0')
  await page.waitForTimeout(350)
  if ((await state()).zoom !== '100%') fail('“0” does not show the whole picture again')
  await page.keyboard.press('Escape')
  if (!(await until(page, ''))) fail('the picture viewer does not close on Escape')
  if (!(await picture.evaluate((p) => p === document.activeElement))) fail('after the viewer closes, the keyboard does not return to the picture')
}
