import { chromium, type Browser, type Page } from '@playwright/test'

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
  // At a second Escape the browser itself shuts a window, at once. What is left of the first one must not shut it when it is opened again.
  await button.focus()
  await page.keyboard.press('Enter')
  await until(page, 'menu')
  await page.waitForTimeout(500)
  for (const key of ['Escape', 'Escape']) await page.keyboard.press(key)
  if (!(await until(page, ''))) return fail('Escape pressed twice leaves the menu open')
  await button.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(900)
  if ((await open(page)) !== 'menu') return fail('the menu shuts by itself when it is opened again right after Escape was pressed twice')
  // While it moves away, something small in it may come to the end of a movement of its own. That does not end the large one.
  const gone = await page.evaluate(() => {
    const menu = document.querySelector<HTMLDialogElement>('#menu')!
    menu.querySelector<HTMLElement>('[data-close]')!.click()
    menu.querySelector('a')!.dispatchEvent(new TransitionEvent('transitionend', { bubbles: true }))
    return !menu.open
  })
  if (gone) fail('the menu is gone before it has moved away, as soon as something in it has finished a small movement')
  if (!(await until(page, ''))) fail('the menu does not close with its own button')
}

/** What lies open when the visitor goes back does not stay on top of the page before. */
export async function backCloses(page: Page, base: string, fail: Say) {
  await page.goto(base + '/shop', { waitUntil: 'load' })
  await page.locator('footer a[href="/journal"], dialog.menu a[href="/journal"]').first().evaluate((a: HTMLAnchorElement) => a.click())
  await page.waitForURL('**/journal')
  await page.locator(':is(.dock, header) [data-open="enquire"]:visible').first().click()
  if (!(await until(page, 'enquire'))) return fail('the enquiry sheet did not open')
  await page.evaluate(() => history.back())
  await page.waitForURL('**/shop')
  if (!(await until(page, ''))) fail(`after going back this still lies open on the page before: ${await open(page)}`)
}

/** A window that was shut before the browser had drawn it, as by two taps on a busy phone, does not take the next one with it. */
export async function staysOpen(page: Page, url: string, fail: Say) {
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(400)
  const press = () => page.locator('[data-open="enquire"]:visible').first().dispatchEvent('click')
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-open="enquire"]')!.click(); document.getElementById('enquire')!.click() })
  if (!(await until(page, ''))) return fail(`shut at once, this still lies open: ${await open(page)}`)
  await press()
  await page.waitForTimeout(900)
  if ((await open(page)) !== 'enquire') fail('the enquiry sheet shuts by itself when it is opened after a hurried one')
}

/** On a computer whose scrollbar takes room of its own, opening a window must not push the page sideways. */
export async function noJump(base: string, fail: Say) {
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
    await page.goto(base + '/shop', { waitUntil: 'load' })
    await page.waitForTimeout(400)
    const place = () => page.evaluate(() => Object.fromEntries([['the page', 'main'], ['the Menu button', '.bar.top [data-open="menu"]'], ['the button for enquiries', '.bar.top .btn.primary']].map(([name, at]) => { const r = document.querySelector(at)!.getBoundingClientRect(); return [name, [r.left, r.width]] })))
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

/** What the viewer shows: how near, which picture of how many, which file, and where it stands. */
const inViewer = (page: Page) => page.evaluate(() => {
  const img = getComputedStyle(document.querySelector('.viewer-img')!), at = new DOMMatrix(img.transform)
  return { zoom: document.querySelector('.viewer-zoom')?.textContent ?? '', count: document.querySelector('.viewer-count')?.textContent ?? '', file: img.backgroundImage, x: at.e, y: at.f, near: at.a }
})

/** The picture viewer of a piece with several photographs, used with nothing but a keyboard. */
export async function viewerByKeys(page: Page, url: string, fail: Say) {
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(400)
  const picture = (n: number) => page.locator('main [data-zoom]').nth(n)
  const press = async (key: string) => { await page.keyboard.press(key); await page.waitForTimeout(350); return inViewer(page) }
  await picture(0).focus()
  await page.keyboard.press('Enter')
  if (!(await until(page, 'viewer'))) return fail('the picture viewer does not open with the keyboard')
  const first = await inViewer(page)
  await press('+')
  const near = await press('+')
  if (near.zoom === first.zoom) fail('“+” does not bring a picture nearer')
  if ((await press('ArrowDown')).y === near.y) fail('the arrow keys do not move an enlarged picture')
  if ((await press('-')).zoom === near.zoom) fail('“-” does not take a picture further away')
  if ((await press('0')).zoom !== '100%') fail('“0” does not show the whole picture again')
  // The whole picture makes room for the next one, and the visitor comes back to the one seen last.
  const next = await press('ArrowRight')
  if (next.file === first.file || !next.count.startsWith('2 of ')) fail(`the arrow keys do not go on to the next picture: the viewer says “${next.count}”`)
  await page.keyboard.press('Escape')
  if (!(await until(page, ''))) fail('the picture viewer does not close on Escape')
  if (!(await picture(1).evaluate((p) => p === document.activeElement))) fail('after the viewer closes, the keyboard does not return to the picture seen last')
}

/** On a phone: two fingers bring a picture nearer, and it stays where it is when one of them is lifted. One finger pushes the whole picture on to the next. */
export async function viewerByFingers(page: Page, url: string, fail: Say) {
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(400)
  await page.locator('main [data-zoom]').first().click()
  if (!(await until(page, 'viewer'))) return fail('the picture viewer does not open on a tap')
  await page.waitForTimeout(500)
  const cdp = await page.context().newCDPSession(page)
  // The browser hands on the moves of a finger from one drawing to the next, so the place of the picture counts once it has come to rest.
  const atRest = async () => { let at = await inViewer(page); for (let n = 0; n < 20; n++) { await page.waitForTimeout(80); const now = await inViewer(page); if (now.x === at.x && now.y === at.y && now.near === at.near) break; at = now } return at }
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...fingers: [number, number, number][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map(([x, y, id]) => ({ x, y, id })) })
  await touch('touchStart', [300, 400, 0])
  for (let x = 280; x >= 160; x -= 20) await touch('touchMove', [x, 400, 0])
  await touch('touchEnd')
  await page.waitForTimeout(350)
  const pushed = await inViewer(page)
  if (!pushed.count.startsWith('2 of ')) fail(`a push with one finger does not show the next picture: the viewer says “${pushed.count}”`)
  await touch('touchStart', [230, 460, 0]); await touch('touchStart', [230, 460, 0], [270, 440, 1])
  for (let i = 1; i <= 6; i++) await touch('touchMove', [230 - i * 8, 460 + i * 4, 0], [270 + i * 8, 440 - i * 4, 1])
  const pinched = await atRest()
  if (pinched.near < 2) fail('two fingers do not bring a picture nearer')
  // Named is the finger that is lifted. The other one stays, and moves a little, as fingers do.
  await touch('touchEnd', [182, 484, 0]); await touch('touchMove', [320, 416, 1])
  const held = await atRest()
  if (Math.hypot(held.x - pinched.x, held.y - pinched.y) > 10) fail(`when one of two fingers is lifted, the picture jumps by ${Math.round(held.x - pinched.x)} and ${Math.round(held.y - pinched.y)} px`)
  await touch('touchEnd')
  await page.keyboard.press('Escape')
  await until(page, '')
}

/** The viewer shows a photograph whole: on a laptop, on a tablet and a phone lying on their side, and on a phone held upright. */
export async function viewerWhole(browser: Browser, url: string, fail: Say) {
  for (const [width, height] of [[1280, 720], [1180, 820], [844, 390], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } })
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForTimeout(400)
    await page.locator('main [data-zoom]').first().click()
    if (!(await until(page, 'viewer'))) { fail(`the picture viewer does not open at ${width}×${height}`); await page.close(); continue }
    await page.waitForTimeout(500)
    const over = await page.evaluate(() => {
      const [img, stage, hint] = ['.viewer-img', '.viewer-stage', '.viewer-bottom'].map((s) => document.querySelector(s)!.getBoundingClientRect())
      return Math.round(Math.max(stage.top - img.top, img.bottom - stage.bottom, stage.left - img.left, img.right - stage.right, hint.bottom - innerHeight))
    })
    if (over > 1) fail(`at ${width}×${height} the viewer cuts off ${over} px of the photograph or of the words beneath it`)
    await page.close()
  }
}
