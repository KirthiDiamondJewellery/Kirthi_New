import { chromium, type Browser, type Page } from '@playwright/test'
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

/**
 * A window opened by a finger or a mouse. Safari puts the ring of the keyboard round whatever a window gives the focus to, after a tap as well:
 * the wordmark in the menu, the grip of the sheet, “Close” above a photograph. Whoever then presses a key has to see it.
 * And an iPhone fills the strip beneath its own bar with the colour of what is fixed or sticky at the lower edge. From something as large
 * as the screen it takes none, so the strip beneath a dark window stayed as pale as the page.
 */
export async function byHand(page: Page, url: string, id: string, opener: string, fail: Say) {
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(400)
  // As a finger does it there: a tap on a button that is given no focus.
  await page.evaluate((opener) => [...document.querySelectorAll<HTMLElement>(opener)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')!.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true, cancelable: true })), opener)
  if (!(await until(page, id))) return fail(`a tap does not open “${id}”`)
  await page.waitForTimeout(500)
  const ring = () => page.evaluate(() => { const a = document.activeElement!; return a !== document.body && getComputedStyle(a).outlineStyle !== 'none' ? a.getAttribute('aria-label') || a.textContent!.trim().slice(0, 40) || a.tagName : '' })
  const worn = await ring()
  if (worn) fail(`after a tap that opens “${id}”, the ring of the keyboard lies round “${worn}”`)
  const edge = await page.evaluate((id) => {
    const none = 'rgba(0, 0, 0, 0)', ground = getComputedStyle(document.querySelector(`#${id} .panel`)!).backgroundColor
    let colour = none
    for (let e = document.elementFromPoint(innerWidth / 2, innerHeight - 4); e; e = e.parentElement) {
      const s = getComputedStyle(e), r = e.getBoundingClientRect()
      if (r.width < innerWidth * 0.9 || r.height <= 10) continue
      if (colour === none) colour = s.backgroundColor
      if (s.position === 'fixed' || s.position === 'sticky') return r.height < innerHeight * 0.9 && colour === ground
    }
    return false
  }, id)
  if (!edge) fail(`beneath the bar of an iPhone “${id}” ends in the colour of the page`)
  await page.keyboard.press('Shift')
  if (!(await ring())) fail(`after a tap and then a key, nothing shows where the keyboard is in “${id}”`)
  await page.keyboard.press('Escape')
  await until(page, '')
  await page.setViewportSize(size)
}

/**
 * With its keyboard up an iPhone shows a strip of the page beneath the lower edge of the window, and cuts everything there that is fixed
 * to the screen. So the page itself has to go on there in the colour of the sheet, also after the phone has pushed it up beneath the sheet.
 */
export async function goesOnBeneath(page: Page, url: string, fail: Say) {
  const size = page.viewportSize()!
  for (const [width, height] of [[390, 700], [1180, 820]]) {
    await page.setViewportSize({ width, height })
    await page.goto(url, { waitUntil: 'load' })
    await page.locator(':is(.dock, header, main) [data-open="enquire"]:visible').first().click()
    if (!(await until(page, 'enquire'))) return fail('the enquiry sheet did not open')
    await page.waitForTimeout(600)
    for (const by of [0, 300]) {
      const wrong = await page.evaluate(async (by) => {
        scrollBy({ top: by, behavior: 'instant' })
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const sheet = document.querySelector('#enquire .panel')!, s = sheet.getBoundingClientRect(), colour = (e: Element) => getComputedStyle(e).backgroundColor
        // What the page itself holds there: neither inside a window nor fixed to the screen, because both are cut.
        const strips = [...document.body.children].filter((e) => !(e instanceof HTMLDialogElement) && getComputedStyle(e).position === 'absolute' && colour(e) === colour(sheet))
        return strips.some((e) => { const r = e.getBoundingClientRect(); return r.left <= s.left + 1 && r.right >= s.right - 1 && Math.abs(r.top - innerHeight) < 2 && r.height > 200 }) ? '' : strips.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.top)} to ${Math.round(r.bottom)}` }).join(', ') || 'nothing in its colour'
      }, by)
      if (wrong) fail(`at ${width}×${height}${by ? ', pushed up by a phone' : ''}, the page shows through beneath the enquiry sheet, where an iPhone has its keyboard (${wrong})`)
    }
    await page.keyboard.press('Escape')
    await until(page, '')
  }
  await page.setViewportSize(size)
}

/**
 * A jump to a place in the same page (past the menu, to a group of questions) and then to another page. For such a jump the browser
 * makes an entry that Next.js does not know: on the way back the address changed, and the page stayed. The same for a tap on “Menu”
 * before the script was there, which only changes the address.
 */
export async function placesWithin(page: Page, base: string, fail: Say) {
  const head = () => page.evaluate(() => document.querySelector('main h1')?.textContent?.trim() ?? '')
  const thereAndBack = async (what: string, address: string) => {
    const was = await head()
    await page.locator('footer a[href="/journal"], dialog.menu a[href="/journal"]').first().evaluate((a: HTMLAnchorElement) => a.click())
    await page.waitForURL('**/journal')
    await page.waitForFunction((was) => document.querySelector('main h1')?.textContent?.trim() !== was, was, { timeout: 5000 }).catch(() => {})
    await page.evaluate(() => history.back())
    await page.waitForURL(`**${address}`)
    const from = Date.now()
    while ((await head()) !== was) {
      if (Date.now() - from > 4000) return fail(`${what}, the way back changes the address to ${address} and leaves “${await head()}” on the screen`)
      await page.waitForTimeout(100)
    }
  }
  await page.goto(base + '/shop', { waitUntil: 'load' })
  await page.waitForTimeout(400)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/shop#content')
  await thereAndBack('after “Skip to content”', '/shop#content')
  await page.goto(base + '/contact', { waitUntil: 'load' })
  await page.goto(base + '/shop#menu', { waitUntil: 'load' })
  if (!(await until(page, 'menu'))) return fail('a tap on “Menu” before the script was there is not answered afterwards')
  await thereAndBack('after a tap on “Menu” before the script was there', '/shop')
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

/**
 * From one page to the next. The menu stays until the chosen page lies beneath it, so that the old one is not seen once more. The
 * keyboard and a screen reader go on at the heading of the new page, and on the way back at the link that led away. The second tap of
 * somebody who taps everything twice does not press what has only just arrived.
 */
export async function goesOn(page: Page, base: string, fail: Say) {
  const at = () => page.evaluate(() => { const a = document.activeElement; return a?.matches('main h1') ? 'the heading' : a === document.body ? 'nothing' : (a?.outerHTML.slice(0, 80) ?? 'nothing') })
  const settled = async (want: string) => { let is = ''; for (let i = 0; i < 20; i++) { is = await at(); if (is === want || is.startsWith(want)) break; await page.waitForTimeout(50) } return is }
  await page.goto(base + '/shop', { waitUntil: 'load' })
  await page.waitForTimeout(600)
  await page.locator('header [data-open="menu"]').focus()
  await page.keyboard.press('Enter')
  if (!(await until(page, 'menu'))) return fail('the menu does not open')
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const w = window as unknown as { seen: number }, title = document.querySelector('main h1')!.textContent
    w.seen = 0
    setInterval(() => { if (!document.querySelector<HTMLDialogElement>('#menu')!.open && document.querySelector('main h1')?.textContent === title) w.seen++ }, 4)
  })
  await page.locator('#menu a[href="/journal"]').first().focus()
  await page.keyboard.press('Enter')
  await page.waitForURL('**/journal')
  if (!(await until(page, ''))) fail(`after a choice in the menu this still lies open: ${await open(page)}`)
  if (await page.evaluate(() => (window as unknown as { seen: number }).seen)) fail('after a choice in the menu the old page is seen once more before the new one comes')
  const there = await settled('the heading')
  if (there !== 'the heading') fail(`after a choice in the menu the keyboard is not at the heading of the new page, but at ${there}`)
  // A link in the page, and the way back to it.
  await page.goto(base + '/shop', { waitUntil: 'load' })
  await page.waitForTimeout(600)
  await page.locator('main a[href="/"]').first().focus()
  await page.keyboard.press('Enter')
  await page.waitForURL(base + '/')
  const home = await settled('the heading')
  if (home !== 'the heading') fail(`after a link in the page the keyboard is not at the heading of the new page, but at ${home}`)
  await page.evaluate(() => history.back())
  await page.waitForURL('**/shop')
  const back = await settled('<a')
  if (!/^<a[^>]* href="\/"/.test(back)) fail(`after going back the keyboard is not at the link that led away, but at ${back}`)
  // With a finger, always at one place: away by a link, back, and at once away by the same link. That tap counts, whatever was touched there before.
  // The next one, on the page that has come, does not: it is the second of a hurried pair and meets something that was not there the first time.
  await page.locator('main a[href="/"]').first().scrollIntoViewIfNeeded()
  const box = (await page.locator('main a[href="/"]').first().boundingBox())!, spot = [box.x + box.width / 2, box.y + box.height / 2]
  const stuck = await page.evaluate(async ([x, y]) => {
    for (const [path, act] of [['/shop', 'tap'], ['/', 'back'], ['/shop', 'tap'], ['/', 'tap what has just come']]) {
      let n = 0
      for (; n < 800 && (location.pathname !== path || (act === 'tap' && !document.elementFromPoint(x, y)?.closest('main a[href="/"]'))); n++) await new Promise((r) => setTimeout(r, 5))
      if (n === 800) return `${path}, ${act}`
      if (act === 'back') { history.back(); continue }
      if (act !== 'tap') {
        const a = document.body.appendChild(document.createElement('button'))
        a.id = 'just-arrived'
        a.style.cssText = `position:fixed;z-index:999;left:${x - 30}px;top:${y - 30}px;width:60px;height:60px`
        a.onclick = () => { a.dataset.pressed = String(Number(a.dataset.pressed ?? 0) + 1) }
      }
      document.elementFromPoint(x, y)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }))
    }
    return ''
  }, spot)
  if (stuck) return fail(`tapping a link, going back and tapping it again at once gets no further than “${stuck}”`)
  const pressed = () => page.locator('#just-arrived').getAttribute('data-pressed')
  if (await pressed()) fail('the second of two quick taps presses what has only just arrived beneath the finger')
  await page.waitForTimeout(700)
  await page.mouse.click(spot[0], spot[1])
  if ((await pressed()) !== '1') fail('a moment later a tap at the same place still does nothing')
  // “Menu” and “Close” lie at one place, so the second tap would undo the first.
  await page.goto(base + '/shop', { waitUntil: 'load' })
  await page.waitForTimeout(600)
  for (const [button, want] of [['header [data-open="menu"]', 'menu'], ['#menu [data-close]', '']]) {
    const b = (await page.locator(button).first().boundingBox())!
    await page.evaluate(async ([x, y, open]) => {
      for (let i = 0; i < 2; i++) {
        for (let n = 0; i && n < 200 && document.querySelector<HTMLDialogElement>('#menu')!.open !== Boolean(open); n++) await new Promise((r) => setTimeout(r, 5))
        document.elementFromPoint(Number(x), Number(y))!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: i + 1, clientX: Number(x), clientY: Number(y) }))
      }
    }, [b.x + b.width / 2, b.y + b.height / 2, want] as [number, number, string])
    await page.waitForTimeout(700)
    if ((await open(page)) !== want) fail(`two quick taps on “${want ? 'Menu' : 'Close'}” leave the menu ${want ? 'shut' : 'open'}`)
  }
  // Shut with the keyboard, or with the phone's own way back, it opens again at the first tap, although the last one was at the same place.
  const menu = (await page.locator('header [data-open="menu"]').boundingBox())!
  await page.mouse.click(menu.x + menu.width / 2, menu.y + menu.height / 2)
  await page.waitForTimeout(700)
  await page.keyboard.press('Escape')
  const reopened = await page.evaluate(async ([x, y]) => {
    const d = document.querySelector<HTMLDialogElement>('#menu')!
    for (let n = 0; n < 400 && d.open; n++) await new Promise((r) => setTimeout(r, 5))
    document.elementFromPoint(x, y)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }))
    return d.open
  }, [menu.x + menu.width / 2, menu.y + menu.height / 2])
  if (!reopened) fail('shut with Escape, the menu does not open at the next tap on “Menu”')
  // The reading line at the top. Written on the page as a whole, it would make the browser look through the styles of everything in it, in every frame.
  await page.goto(base + '/contact', { waitUntil: 'load' })
  await page.waitForTimeout(400)
  await page.mouse.wheel(0, 400)
  await page.waitForTimeout(400)
  const line = await page.evaluate(() => ({ on: document.documentElement.style.getPropertyValue('--page'), wide: new DOMMatrix(getComputedStyle(document.querySelector('.thread')!).transform).a }))
  if (line.on || !(line.wide > 0)) fail(`the reading line ${line.on ? 'changes a value of the whole page while somebody scrolls' : 'does not grow'}`)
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
  if ((await open(page)) !== 'enquire') return fail('the enquiry sheet shuts by itself when it is opened after a hurried one')
  // While it moves away, small movements inside it come to their end, of a button or of the edge of a field. They are not its own.
  const gone = await page.evaluate(() => {
    const sheet = document.querySelector<HTMLDialogElement>('#enquire')!
    sheet.querySelector<HTMLElement>('[data-close]')!.click()
    sheet.querySelector('input')!.dispatchEvent(new TransitionEvent('transitionend', { bubbles: true }))
    return !sheet.open
  })
  if (gone) fail('the enquiry sheet is gone before it has moved away, as soon as something in it has finished a small movement of its own')
}

/**
 * The enquiry sheet comes up from below, on a wide screen from the side, and then fills its place to the edges. A browser scrolls
 * whatever it can to show what has just been given the focus, the window itself too, and the sheet would stand there at once. When
 * it closes, the page stands where it stood, though a phone may have pushed it about to make room for its keyboard.
 */
export async function comesUp(page: Page, url: string, fail: Say) {
  const size = page.viewportSize()!
  for (const [width, height] of [[390, 640], [1280, 800]]) {
    const say = (m: string) => fail(`at ${width}×${height} ${m}`)
    await page.setViewportSize({ width, height })
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForTimeout(400)
    const seen = await page.evaluate(async (wide) => {
      const sheet = document.querySelector<HTMLDialogElement>('#enquire')!, panel = sheet.querySelector('.panel')!, edge = wide ? 'left' : 'top'
      window.scrollTo(0, 40)
      ;[...document.querySelectorAll<HTMLElement>('[data-open="enquire"]')].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')!.click()
      const first = panel.getBoundingClientRect()[edge], from = performance.now()
      let pushed = 0
      while (performance.now() - from < 900) { await new Promise(requestAnimationFrame); pushed = Math.max(pushed, sheet.scrollTop, sheet.scrollLeft) }
      const r = panel.getBoundingClientRect(), grip = sheet.querySelector('.sheet-grip')!, g = grip.getBoundingClientRect()
      return { first, last: r[edge], pushed, below: innerHeight - r.bottom, seen: grip.contains(document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2)), y: scrollY }
    }, width >= 900)
    if (seen.pushed > 1) say(`the browser scrolls the window of the enquiry sheet by ${Math.round(seen.pushed)} px to show the button in it`)
    if (seen.first - seen.last < 200) say(`the enquiry sheet does not come up, it stands there at once (from ${Math.round(seen.first)} to ${Math.round(seen.last)})`)
    if (Math.abs(seen.below) > 1) say(`the enquiry sheet ends ${Math.round(seen.below)} px above the lower edge of the screen`)
    if (!seen.seen) say('the button that closes the enquiry sheet cannot be seen')
    // As an iPhone does when its keyboard comes.
    await page.evaluate(() => { window.scrollTo(0, 300) })
    await page.keyboard.press('Escape')
    if (!(await until(page, ''))) say('Escape does not close the enquiry sheet')
    // Chrome tells the page only with its next picture that a window has closed.
    await page.waitForTimeout(100)
    const y = await page.evaluate(() => scrollY)
    if (Math.abs(y - seen.y) > 1) say(`after the enquiry sheet the page stands at ${y} instead of ${seen.y}`)
  }
  await page.setViewportSize(size)
}

/** On a slow line somebody taps a link, and before the page has come opens the request form and writes. The page must not shut it. */
export async function staysWhileComing(page: Page, base: string, fail: Say) {
  let held: (() => void)[] | null = []
  await page.route((url) => url.origin === new URL(base).origin, async (r) => { if (held && r.request().headers().rsc) await new Promise<void>((go) => held!.push(go)); await r.continue().catch(() => {}) })
  try {
    await page.goto(base + '/shop', { waitUntil: 'load' })
    await page.waitForTimeout(600)
    await page.locator('main a[href="/"]').first().click()
    await page.waitForTimeout(600)
    if (new URL(page.url()).pathname !== '/shop') return fail('the page comes although the line stands still, so this test says nothing')
    await page.locator('[data-open="enquire"]:visible').first().click()
    if (!(await until(page, 'enquire'))) return fail('while a page is on its way the enquiry sheet does not open')
    await page.locator('#enquire [name="name"]').click()
    await page.keyboard.type('Half a na')
    const waiting = held; held = null; waiting.forEach((go) => go())
    await page.waitForURL(base + '/')
    await page.waitForTimeout(500)
    if ((await open(page)) !== 'enquire') return fail('a page that was asked for before shuts the enquiry sheet while somebody writes in it')
    await page.keyboard.type('me')
    const name = await page.locator('#enquire [name="name"]').inputValue()
    if (name !== 'Half a name') fail(`while somebody writes, a page that comes takes the keyboard away: the field holds “${name}”`)
  } finally { held = null; await page.unrouteAll({ behavior: 'ignoreErrors' }) }
}

/** What tells somebody that a page is on its way: the link that is marked, the words of the line, and the link in it. */
const comingNow = (page: Page) => page.evaluate(() => {
  const line = document.querySelector('.coming'), box = line?.firstElementChild?.getBoundingClientRect(), marked = [...document.querySelectorAll('[data-coming]')].map((a) => a.getAttribute('href'))
  // Whether a finger still reaches every button in sight, the dock at the foot of a phone first of all.
  const covered = box ? [...document.querySelectorAll('.dock .btn, .bar.top a')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.top < box.bottom && r.bottom > box.top && r.left < box.right && r.right > box.left }).length : 0
  const seen = Boolean(box && line?.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 6)) && box.top >= 0 && box.bottom <= innerHeight)
  return { marked, seen, says: line?.textContent?.trim() ?? null, way: line?.querySelector('a')?.getAttribute('href') ?? null, role: line?.getAttribute('role') ?? null, covered, wide: document.documentElement.scrollWidth - innerWidth, keyboard: Boolean(line?.contains(document.activeElement)) }
})

/**
 * A page that does not come. The link that was tapped stays marked at once, after a second a line says that it is coming, and after ten
 * seconds the line has an ordinary link to it. All of it goes with the page, with the way back, with another link, and with a link to the
 * page that is open. Nothing of it is seen for a page that comes at once, for a new tab, or for a place on the same page.
 */
export async function saysItIsComing(page: Page, base: string, fail: Say) {
  const held: { path: string; go: () => void }[] = [], free = new Set<string>()
  // What is fetched in advance carries a name of its own (next-router-prefetch). Let through, it would bring the page at once.
  await page.route((url) => url.origin === new URL(base).origin, async (r) => { const h = r.request().headers(), path = new URL(r.request().url()).pathname; if ((h.rsc || h['next-router-prefetch']) && !free.has(path) && !free.has('*')) await new Promise<void>((go) => held.push({ path, go })); await r.continue().catch(() => {}) })
  /** Lets one page come, or whatever was held back. */
  const letGo = (path: string) => { free.add(path); held.filter((h) => path === '*' || h.path === path).forEach((h) => h.go()) }, quiet = async (when: string) => { const now = await comingNow(page); if (now.marked.length || now.says) fail(`${when} something still says that a page is coming: ${JSON.stringify(now)}`) }
  const size = page.viewportSize()!, home = page.locator('main a[href="/"]').first(), other = page.locator('.foot a[href="/contact"]').first()
  try {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto(base + '/shop', { waitUntil: 'load' }); await page.locator('html[data-ready]').waitFor()
    await quiet('before anything is tapped')
    const before = await page.evaluate(() => document.querySelector('main a[href="/"]')!.getBoundingClientRect().width)
    await home.click(); await page.waitForTimeout(150)
    const first = await comingNow(page)
    if (first.marked.join() !== '/') fail(`a link whose page is on its way is not marked: ${JSON.stringify(first)}`)
    if (first.says) fail(`the line stands there before a second has passed: “${first.says}”`)
    await page.waitForTimeout(1100)
    const late = await comingNow(page)
    if (late.says !== 'One moment.' || late.role !== 'status') fail(`after a second no line says that the page is coming: ${JSON.stringify(late)}`)
    if (!late.seen) fail('the line that says that a page is coming is not in sight')
    if (late.covered) fail('the line that says that a page is coming lies over a button'); if (late.wide > 1) fail(`the line that says that a page is coming makes the page ${late.wide} px too wide`)
    if (Math.abs((await page.evaluate(() => document.querySelector('main a[href="/"]')!.getBoundingClientRect().width)) - before) > before * 0.06) fail('the link changes its size while its page is coming')
    // Another link is marked instead, and the line begins anew.
    await other.scrollIntoViewIfNeeded(); await other.click(); await page.waitForTimeout(150)
    const second = await comingNow(page); if (second.marked.join() !== '/contact' || second.says) fail(`when another link is tapped, the first one stays: ${JSON.stringify(second)}`)
    // And for somebody who has the letters twice as large.
    await page.evaluate(() => { const all = [...document.querySelectorAll<HTMLElement>('.dock *, .coming')], sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize)); all.forEach((e, i) => { e.style.fontSize = `${sizes[i] * 2}px` }) })
    await page.waitForTimeout(10_200)
    const long = await comingNow(page)
    if (!/^This is taking longer than it should\.\s+Open the page$/.test(long.says ?? '') || long.way !== '/contact') fail(`after ten seconds the line has no ordinary link to the page: ${JSON.stringify(long)}`)
    if (!long.seen) fail('the longer line is not in sight')
    if (long.covered) fail('the longer line lies over a button'); if (long.keyboard) fail('the line takes the keyboard')
    // The page that is open already, tapped in the menu, ends the wait.
    await page.evaluate(() => { const a = document.querySelector<HTMLAnchorElement>('#menu a[href="/shop"]') ?? document.querySelector<HTMLAnchorElement>('a[href="/shop"]'); a?.click() }); await page.waitForTimeout(300)
    await quiet('after a link to the page that is open')
    await home.click(); await page.waitForTimeout(1200); letGo('/'); await page.waitForURL(base + '/'); await page.waitForTimeout(200)
    await quiet('when the page has come')
    // For half a second after a page has come, a tap at the same place is taken for the second half of a double tap.
    await page.waitForTimeout(700)
    await page.locator('.foot a[href="/contact"]').first().click(); await page.waitForTimeout(1200)
    const again = await comingNow(page); if (!again.says) fail(`on the next page nothing says any more that a page is coming: ${page.url()} ${JSON.stringify(again)}`)
    await page.goBack(); await page.waitForTimeout(600); await quiet('on the way back')
    // What is still held back comes first. Cut off by the next step, it would have Next.js load that page in full, in the middle of it.
    letGo('*'); await page.waitForTimeout(600)
    await page.goto(base + '/shop', { waitUntil: 'load' }); await page.locator('html[data-ready]').waitFor(); free.clear()
    // A new tab, a place on the page, and a link to somewhere else are not waited for here.
    const [tab] = await Promise.all([page.context().waitForEvent('page'), home.click({ modifiers: ['ControlOrMeta'] })]); await tab.close(); await page.waitForTimeout(150); await quiet('after a link is opened in a new tab')
    await page.evaluate(() => document.querySelector<HTMLAnchorElement>('.skip')!.click()); await page.waitForTimeout(150); await quiet('after a link to a place on the page')
    // But a jump to such a place does not stop a page that is on its way.
    await page.goto(base + '/shop', { waitUntil: 'load' }); await page.locator('html[data-ready]').waitFor()
    await home.click(); await page.waitForTimeout(1200); if (!(await comingNow(page)).says) fail('after a page was loaded anew no line says that the next one is coming')
    await page.evaluate(() => document.querySelector<HTMLAnchorElement>('.skip')!.click()); await page.waitForTimeout(150)
    if (!(await comingNow(page)).says) fail('a jump to a place on the page takes away the line, although the page is still on its way')
    letGo('*'); await page.waitForURL(base + '/')
    // WebKit takes no answer from here that leads on. There the site itself gives it: an address in capitals leads to the one without.
    const webkit = page.context().browser()?.browserType().name() === 'webkit'
    // An address that leads to the page that is open, as that of a page taken down may, and one that is a file: no other page comes.
    await page.route((url) => url.pathname === '/contact', async (r) => {
      const { search } = new URL(r.request().url())
      if (r.request().headers()['next-router-prefetch']) return r.abort().catch(() => {})
      await (webkit ? r.continue({ url: `${base}/SHOP${search}` }) : r.fulfill({ status: 307, headers: { location: '/shop' + search } })).catch((e) => fail(`an address cannot be made to lead elsewhere, so this test says nothing: ${e}`))
    })
    await page.goto(base + '/shop', { waitUntil: 'load' }); await page.locator('html[data-ready]').waitFor()
    await other.scrollIntoViewIfNeeded(); await other.click(); await page.waitForTimeout(1500); await quiet('after a link that leads back to the page that is open')
    await page.evaluate(() => { const a = document.createElement('a'); a.href = '/share.png'; a.onclick = (e) => e.preventDefault(); document.body.append(a); a.click(); a.remove() })
    await page.waitForTimeout(1200); await quiet('after a link to a file')
  } finally { letGo('*'); await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.setViewportSize(size) }
}

/** On a computer whose scrollbar takes room of its own, opening a window must not push the page sideways. */
export async function noJump(base: string, fail: Say) {
  const browser = withKey(await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] }))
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
  // The page hears of the closing a moment after it.
  if (!(await picture(1).evaluate(async (p) => { for (let n = 0; n < 20 && p !== document.activeElement; n++) await new Promise((r) => setTimeout(r, 50)); return p === document.activeElement }))) fail('after the viewer closes, the keyboard does not return to the picture seen last')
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
  // Two taps, as slowly as a hand may make them on a phone, bring the whole picture back, and two more come nearer.
  for (const near of [false, true]) {
    for (let n = 0; n < 2; n++) { await touch('touchStart', [200, 420, 0]); await touch('touchEnd'); if (!n) await page.waitForTimeout(260) }
    const now = await atRest()
    if (now.near > 1 !== near) fail(`two taps on a picture ${near ? 'do not come nearer' : 'do not show the whole of it again'} (${now.near}×)`)
    await page.waitForTimeout(500)
  }
  // An iPhone tells the page the first of two quick taps alone, and then that there were two.
  await touch('touchStart', [200, 420, 0]); await touch('touchEnd')
  await page.locator('.viewer-stage').dispatchEvent('dblclick', { clientX: 200, clientY: 420 })
  const told = await atRest()
  if (told.near > 1) fail(`two taps, told as an iPhone tells them, do nothing to a picture (${told.near}×)`)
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
