import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

/**
 * How the pages look, measured. A comparison with a kept picture is made at two widths, with letters of the usual size and
 * without a keyboard, and it defends whatever was there when the picture was taken. Each of these was wrong once.
 */
type Say = (m: string) => void
const visit = async (page: Page, url: string, width: number, height = 800) => {
  await page.setViewportSize({ width, height })
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(350)
}
const isShown = (page: Page, selector: string) => page.locator(selector).first().isVisible()

/** Whoever moves with the Tab key sees where they are: nothing they reach lies beneath the bar at the top or the buttons at the bottom. Down the page from its top, and up from its foot. */
export async function stopsInSight(page: Page, url: string, fail: Say) {
  for (const [width, height] of [[1366, 768], [390, 700]]) for (const key of ['Tab', 'Shift+Tab']) {
    await visit(page, url, width, height)
    if (key !== 'Tab') await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
    for (let n = 0, first = ''; n < 150; n++) {
      await page.keyboard.press(key)
      const stop = await page.evaluate(() => {
        const e = document.activeElement
        if (!e || e === document.body) return null
        const b = e.getBoundingClientRect(), own = e.closest('.bar, .dock')
        const seen = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1], [0.5, 0.9]].some(([x, y]) => { const top = document.elementFromPoint(b.left + b.width * x, b.top + b.height * y); return top && (e.contains(top) || top.contains(e)) && top.closest('.bar, .dock') === own })
        return { seen, name: (e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || e.tagName).trim().slice(0, 40), at: `${Math.round(b.left)} ${Math.round(b.top + scrollY)}` }
      })
      if (!stop || stop.at === first) break
      first ||= stop.at
      if (!stop.seen) fail(`at ${width}×${height} the ${key} key stops at “${stop.name}”, which lies beneath the bar or the buttons`)
    }
  }
}

/** For a reader who has the letters alone shown twice as large, and on a phone that shows the whole page so, which leaves 206 px: the words of the bar lie beside each other, and the menu can be closed. */
export async function bigLetters(page: Page, url: string, fail: Say) {
  for (const width of [206, 390, 900, 1280]) {
    await visit(page, url, width, width < 300 ? 422 : 844)
    if (width > 300) await page.evaluate(() => { const all = [...document.querySelectorAll<HTMLElement>('body *')], sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize)); all.forEach((e, i) => { e.style.fontSize = `${sizes[i] * 2}px` }) })
    const look = async (where: string, at: string) => {
      const all = await page.evaluate((at) => [...document.querySelectorAll(at)].filter((e) => e.getClientRects().length).map((e) => {
        const r = document.createRange(); r.selectNodeContents(e)
        const [a, b] = [e.getBoundingClientRect(), r.getBoundingClientRect()]
        return { name: (e.textContent ?? '').trim(), left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) }
      }), at)
      all.forEach((a, i) => {
        if (a.left < -1 || a.right > width + 1) fail(`at ${width} px with large letters “${a.name}” ${where} stands from ${Math.round(a.left)} to ${Math.round(a.right)}`)
        for (const b of all.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) fail(`at ${width} px with large letters “${a.name}” ${where} lies over “${b.name}”`)
      })
    }
    await look('on the page', '.bar.top :is(.wordmark, .btn, .menu-btn), .dock .btn')
    await page.locator('header [data-open="menu"]').evaluate((b: HTMLElement) => b.click())
    await page.waitForTimeout(500)
    await look('in the menu', 'dialog[open] :is(.wordmark, .menu-close)')
  }
}

/** On paper nothing stays in place while the page moves on: a bar or a button would stand on every sheet, over the words. */
export async function onPaper(page: Page, url: string, fail: Say) {
  await visit(page, url, 1280)
  await page.emulateMedia({ media: 'print' })
  const stay = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => { const { position } = getComputedStyle(e); return e.getClientRects().length && (position === 'fixed' || (position === 'sticky' && !e.closest('main'))) }).map((e) => `${e.tagName.toLowerCase()}.${e.className}`))
  for (const name of stay) fail(`printed, ${name} stands on every sheet`)
  await page.emulateMedia({ media: null })
}

/** The panel for requests says how to close it: with a word at the side of a wide screen, with the grip a phone has. */
export async function sheetCloses(page: Page, url: string, fail: Say) {
  for (const width of [390, 1180, 1440]) {
    await visit(page, url, width)
    await page.locator('[data-open="enquire"]:visible').first().click()
    await page.waitForTimeout(600)
    const closer = page.locator('#enquire .sheet-grip'), height = Math.round((await closer.boundingBox())?.height ?? 0)
    if (height < 44) fail(`at ${width} px what closes the panel for requests is ${height} px high`)
    if (width >= 900 && !/close/i.test(await closer.innerText())) fail(`at ${width} px no word says how to close the panel for requests`)
    await closer.click()
    await page.waitForTimeout(600)
    if (await page.evaluate(() => (document.getElementById('enquire') as HTMLDialogElement).open)) fail(`at ${width} px the panel for requests does not close`)
  }
}

/** One main button at a time: while the page's own is in sight on a phone, the one at the foot steps back, and comes again. */
export async function oneMainButton(page: Page, url: string, fail: Say) {
  await visit(page, url, 390)
  const own = page.locator('main .btn.primary[data-open="enquire"]').last()
  await own.evaluate((b) => b.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(500)
  if (await isShown(page, '.dock')) fail('on a phone two main buttons stand above each other: the page’s own and the one at the foot')
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(500)
  if (!(await isShown(page, '.dock'))) fail('on a phone the button at the foot does not come back')
}

/** Where the form itself stands, no button opens a second copy of it. The one in the menu leads to it. */
export async function oneForm(page: Page, url: string, fail: Say) {
  for (const width of [390, 1440]) {
    await visit(page, url, width)
    if (await isShown(page, ':is(.dock, header) [data-open="enquire"]:visible')) fail(`at ${width} px a button opens a second copy of the form that stands on the page`)
    await page.locator('header [data-open="menu"]').click()
    await page.locator('dialog.menu [data-open="enquire"]').click()
    const led = await page.waitForFunction(() => { const top = document.querySelector('main .ask')!.getBoundingClientRect().top; return !document.querySelector('dialog[open]') && top > 0 && top < innerHeight / 2 }, null, { timeout: 3000 }).then(() => true, () => false)
    if (!led) fail(`at ${width} px the button in the menu does not lead to the form that stands on the page`)
  }
}

type Colour = number[]
const over = (c: string, ground: Colour = [0, 0, 0]): Colour => { const [r, g, b, a = 1] = (c.match(/[\d.]+/g) ?? []).map(Number); return [r, g, b].map((v, i) => v * a + ground[i] * (1 - a)) }
const light = (c: Colour) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: Colour, b: Colour) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)

/** Three to one on every ground a section can have: the main button and the edge of a field against what is around them, and the ring that shows where the keyboard is, which nothing cuts off. */
export async function standsOut(page: Page, url: string, fail: Say) {
  const said = new Set<string>()
  for (const width of [390, 1366]) {
    await visit(page, url, width)
    // From here on the browser takes the focus for that of a keyboard, and draws the ring.
    await page.keyboard.press('Tab')
    // The bar and the button at the foot come first, from the top of the page: that button steps back when the walk brings the page's own into sight.
    for (const part of [':is(header, .dock)', ':is(main, .foot)']) for (const one of await page.locator(`${part} :is(a, button, input, select, textarea, [tabindex="0"]):visible`).elementHandles()) {
      const is = await one.evaluate((one) => {
        const at = one as HTMLElement
        if (at.tabIndex < 0) return null
        at.focus()
        // The handle of a comparison lies unseen over its pictures, which carry the ring for it.
        const e = at.closest('.compare') ?? at, s = getComputedStyle(e), ring = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset), b = e.getBoundingClientRect()
        let around = e.parentElement, cut = false
        for (let box = e.parentElement; box && box !== document.body; box = box.parentElement) {
          const r = box.getBoundingClientRect(), { overflowX, overflowY } = getComputedStyle(box)
          // A picture as wide as the window has its ring above and beneath it: at the sides there is no room for one.
          if ((overflowX !== 'visible' && (Math.max(0, b.left - ring) < r.left - 1 || Math.min(innerWidth, b.right + ring) > r.right + 1)) || (overflowY !== 'visible' && (b.top - ring < r.top - 1 || b.bottom + ring > r.bottom + 1))) cut = true
        }
        while (around && /^rgba\(.*, 0\)$/.test(getComputedStyle(around).backgroundColor)) around = around.parentElement
        return {
          name: (at.getAttribute('aria-label') || at.textContent || at.getAttribute('name') || at.tagName).trim().slice(0, 40), on: around?.closest('[class*="tone-"], .page-head, header, .dock, .foot')?.className ?? 'the page',
          ground: around ? getComputedStyle(around).backgroundColor : 'rgb(255, 255, 255)', ring: s.outlineStyle === 'none' ? null : s.outlineColor, cut,
          fill: e.matches('.btn.primary') ? s.backgroundColor : null, edge: e.matches('input, select, textarea') ? s.borderTopColor : null,
        }
      })
      if (!is) continue
      const ground = over(is.ground), weak = (what: string, c: string | null) => { const by = c ? contrast(over(c, ground), ground) : 0; return by < 3 ? `${what} ${by.toFixed(2)}` : '' }
      const wrong = [weak('the ring of the keyboard', is.ring), is.fill ? weak('the button', is.fill) : '', is.edge ? weak('the edge', is.edge) : '', is.cut ? 'the ring is cut off' : ''].filter(Boolean).join(', ')
      // One line for each kind of thing on each ground, not one for every link of a list.
      if (wrong && !said.has(is.on + wrong)) { said.add(is.on + wrong); fail(`“${is.name}” on ${is.on} cannot be told from what is around it (3 is needed): ${wrong}`) }
    }
  }
}

/** What the mouse points at answers with a colour or a line. It does not move, and neither do its words: one of each kind is tried. */
export async function staysPut(page: Page, url: string, fail: Say) {
  await visit(page, url, 1366)
  const tried = new Set<string>()
  for (const at of await page.locator(':is(header, main, .foot) :is(a, button, summary):visible').all()) {
    const kind = await at.evaluate((e) => [e.tagName, e.className, e.parentElement?.className].join(' '))
    if (tried.has(kind)) continue
    tried.add(kind)
    const stands = () => at.evaluate((e) => [e, ...e.querySelectorAll('*')].flatMap((p) => { const r = p.getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.width, r.height] }))
    await page.mouse.move(0, 0)
    await at.scrollIntoViewIfNeeded()
    await page.waitForTimeout(170)
    const before = await stands(), [x, y] = await at.evaluate((e) => { const r = e.getClientRects()[0]; return [r.left + r.width / 2, r.top + r.height / 2] })
    await page.mouse.move(x, y)
    await page.waitForTimeout(170)
    const after = await stands(), moved = Math.max(...before.map((v, i) => Math.abs(v - after[i])))
    if (moved > 0.5) fail(`“${(await at.innerText()).trim().slice(0, 40)}” moves by ${moved.toFixed(0)} px when the mouse points at it`)
  }
}

/** A window with little height, as on a phone on its side or on a page enlarged to four times its size, belongs to the page: no bar stays at its edges. On its side a phone has the buttons at the top, and a piece stands whole beside its words. */
export async function lowWindow(page: Page, url: string, fail: Say) {
  for (const [width, height] of [[844, 340], [667, 320], [320, 256]]) {
    await visit(page, url, width, height)
    const is = await page.evaluate(() => ({
      across: document.documentElement.scrollWidth, buttons: [...document.querySelectorAll('.bar-actions .btn')].some((e) => e.getClientRects().length), form: Boolean(document.querySelector('main form')),
      picture: document.querySelector('.piece-top .gallery-track > *')?.getBoundingClientRect().height ?? 0, beside: document.querySelector('.piece-info')?.getBoundingClientRect().left ?? null,
    }))
    if (is.across > width) fail(`at ${width}×${height} the page is ${is.across} px wide`)
    if (width >= 600) {
      if (!is.buttons && !is.form) fail(`at ${width}×${height} the bar at the top has no button that leads to the house`)
      if (is.picture > height) fail(`at ${width}×${height} the photograph of the piece is ${Math.round(is.picture)} px high`)
      if (is.picture && is.beside !== null && is.beside < 100) fail(`at ${width}×${height} the words about the piece stand beneath its photograph`)
    }
    await page.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }))
    const kept = await page.evaluate(() => [...document.querySelectorAll('.bar.top, .dock')].map((e) => e.getBoundingClientRect()).filter((r) => r.height && r.bottom > 0 && r.top < innerHeight).reduce((sum, r) => sum + r.height, 0))
    if (kept) fail(`at ${width}×${height} the bars at the edges keep ${Math.round(kept)} px of it`)
  }
}

/** The headline of a dark head begins at the margin of the page. What comes first beneath it has the room every section has, and no line above it: a list, a form, or the words that say a list is empty. */
export async function beneathHead(page: Page, url: string, fail: Say) {
  for (const [width, room] of [[390, 44], [1366, 72]]) {
    await visit(page, url, width)
    const { inset, first, line } = await page.evaluate(() => {
      const head = document.querySelector('main :is(.page-head, .hero)')!, end = head.getBoundingClientRect().bottom, after = [...document.querySelectorAll('main *')].filter((e) => head.compareDocumentPosition(e) & 4 && !head.contains(e) && e.getClientRects().length && !e.closest('.vh'))
      const seen = after.find((e) => e.matches('img, video') || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
      const line = after.find((e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return parseFloat(s.borderTopWidth) > 0 && r.width > 200 && r.top - end < 60 && !e.matches('input, select, textarea, .btn') })
      return { inset: Math.round(head.querySelector('h1')!.getBoundingClientRect().left - parseFloat(getComputedStyle(document.querySelector('.bar.top')!).paddingLeft)), first: seen ? Math.round(seen.getBoundingClientRect().top - end) : null, line: line ? Math.round(line.getBoundingClientRect().top - end) : null }
    })
    if (inset) fail(`at ${width} px the headline begins ${inset} px beside the margin`)
    if (line !== null) fail(`at ${width} px a line stands ${line} px beneath the dark head`)
    if (first !== null && first < room - 1) fail(`at ${width} px what comes first beneath the dark head has ${first} px of room instead of ${room}`)
  }
}

/** "Wide" goes from one margin of the page to the other, and "Full bleed" to both edges of the window. On a reading page words keep their column at both. The page is never wider than the window. */
export async function widthSettings(page: Page, url: string, fail: Say) {
  for (const width of [320, 390, 900, 1366, 1920]) {
    await visit(page, url, width)
    const { whole, margin, column, all, names } = await page.evaluate(() => ({
      whole: document.documentElement.scrollWidth, margin: parseFloat(getComputedStyle(document.querySelector('.bar.top')!).paddingLeft),
      // Where the words of a section without a width of its own stand. At "Full bleed" words keep this place, and on a reading page at "Wide" too.
      column: document.querySelector('section.wrap:not(.bleed, .align-center, .align-end) > .richtext')?.getBoundingClientRect().toJSON() as DOMRect | undefined,
      all: [...document.querySelectorAll('section.wrap.bleed')].flatMap((s) => [...s.querySelectorAll('figure, .pair, .grid-gallery, .gallery, .compare, .split, .cmp-frame, .richtext > :not(figure)')].filter((e) => !e.parentElement!.closest('.pair, .grid-gallery, .gallery, .split, .compare, .techniques')).map((e) => {
        // Of photographs in rows, the photographs reach the edges, not only the frame around them.
        const sides = (e.matches('.grid-gallery') ? [...e.children] : [e]).map((x) => x.getBoundingClientRect())
        return { what: `${s.getAttribute('data-block')}, ${s.matches('.full') ? 'full bleed' : 'wide'},`, full: s.matches('.full'), words: e.matches('.richtext > :not(figure)'), kept: s.matches(':is(.full, [data-ground="stone"] *):not(.align-center, .align-end)'), table: e.matches('.cmp-frame'), left: Math.round(Math.min(...sides.map((r) => r.left))), right: Math.round(Math.max(...sides.map((r) => r.right))) }
      })),
      // A name begins right beneath its picture, at the margin when the picture reaches the edge of the window, and in rows a little further in.
      names: [...document.querySelectorAll('section.wrap.bleed :is(figcaption, .gallery-meta) > :first-child')].filter((e) => e.getClientRects().length).map((e) => {
        const at = e.closest('figure, .gallery')!.querySelector('.media')!.getBoundingClientRect().left
        return { name: e.textContent, by: Math.round(e.getBoundingClientRect().left - at), want: e.closest('.full > :is(.pair, .grid-gallery)') ? 12 : at < 1 ? Math.round(parseFloat(getComputedStyle(e.closest('section')!).paddingLeft)) : 0 }
      }).filter((n) => Math.abs(n.by - n.want) > 1),
    }))
    if (whole > width) fail(`at ${width} px the page is ${whole} px wide`)
    if (!all.length) fail('nothing on this page is set to “Wide” or “Full bleed”')
    for (const { name, by, want } of names) fail(`at ${width} px the name “${name}” begins ${by} px further in than its picture instead of ${want}`)
    for (const { what, full, words, kept, table, left, right } of all) {
      const [from, to] = words && kept && column ? [Math.round(column.left), Math.round(column.right)] : full && !words && !table ? [0, width] : [Math.round(margin), Math.round(width - margin)]
      // On a phone there is no room to give, so "Wide" changes nothing there, and a table is pushed sideways from edge to edge.
      const good = words ? left >= from - 1 && right <= to + 1 : (width < 900 && (!full || table)) || (Math.abs(left - from) < 2 && Math.abs(right - to) < 2)
      if (!good) fail(`at ${width} px ${what} stands from ${left} to ${right} instead of ${from} to ${to}`)
    }
  }
}

/** "Alignment" moves the words, and with them the heading, the buttons, a number, and a photograph narrower than its column. On a wide screen the heading of a section keeps its column. A list, a table, a film and a form keep their whole width. */
export async function movedWhole(page: Page, url: string, fail: Say) {
  for (const width of [390, 768, 900, 1366]) {
    await visit(page, url, width)
    const { set, astray, shrunk, jumping } = await page.evaluate(() => {
      const set = [...document.querySelectorAll('.align-center, .align-end')], r = document.createRange(), margin = parseFloat(getComputedStyle(document.querySelector('.bar.top')!).paddingLeft)
      return { set: set.length, shrunk: set.flatMap((s) => {
        const full = s.appendChild(document.createElement('div')); full.style.justifySelf = 'stretch'
        const room = full.getBoundingClientRect().width; full.remove()
        return [...s.querySelectorAll(':scope > :is(.people, .tiles, .stories, .strip, .journal-list, .techniques, .rows, .questions, .cmp-frame, .beyond, .form)')].map((e) => [Math.round(e.getBoundingClientRect().width), Math.round(Math.min(room, parseFloat(getComputedStyle(e).maxWidth) || room))]).filter(([is, whole]) => is < whole - 2).map(([is, whole]) => `${s.getAttribute('data-block')} (${is} of ${whole} px)`)
      // A photograph beside or beneath another fills its place before its file has come, so that the page does not jump when it arrives.
      }), jumping: set.flatMap((s) => [...s.querySelectorAll('.photos .pair > figure, .bleed .sequence > figure')].map((e) => {
        for (const i of e.querySelectorAll('img')) { i.removeAttribute('srcset'); i.removeAttribute('src') }
        return [Math.round(e.getBoundingClientRect().width), Math.round(parseFloat(getComputedStyle(e.parentElement!).gridTemplateColumns.split(' ')[e.matches('.pair > :last-child') ? 1 : 0]))]
      }).filter(([is, whole]) => is < whole - 2).map(([is, whole]) => `${s.getAttribute('data-block')} (${is} of ${whole} px)`)), astray: set.flatMap((s) => [
        // The words of a question end before its sign, and the point after a number is not among the words measured.
        ...[...s.querySelectorAll(':is(.cta, .place, .techniques > div, .people > div, .years > li, .rows > *, .rows > * > div, .questions summary, .questions > details, div:has(> .richtext)) > :not(summary)')].filter((e) => { r.selectNodeContents(e); const end = s.matches('.align-end'), is = r.getBoundingClientRect(), box = e.parentElement!.getBoundingClientRect(); return is.width && Math.abs(end ? is.right - box.right : (is.left + is.right - box.left - box.right) / 2) > (end && e.matches('summary > *') ? 40 : 6) }),
        // Words in a text stand in the middle or at the end of the column that words have there.
        ...[...s.querySelectorAll(':scope > .richtext > :is(p, h2, h3)')].filter((e) => {
          const own = s.appendChild(document.createElement('blockquote')); own.style.justifySelf = 'stretch'
          const box = own.getBoundingClientRect(); own.remove(); r.selectNodeContents(e); const is = r.getBoundingClientRect()
          return Math.abs(s.matches('.align-end') ? is.right - box.right : (is.left + is.right - box.left - box.right) / 2) > 6
        }),
        // The line beside a quotation stands right beside its words.
        ...[...s.querySelectorAll('.richtext > blockquote')].filter((e) => { r.selectNodeContents(e); const lines = r.getClientRects(); return lines.length === 1 && lines[0].left - e.getBoundingClientRect().left > 20 }),
        // The number of a step stands right above its words, also beside a step that is taller.
        ...[...s.querySelectorAll('.rows > :has(> .n)')].filter((e) => { r.selectNodeContents(e.firstElementChild!); return e.lastElementChild!.getBoundingClientRect().top - r.getBoundingClientRect().bottom > 12 }),
        // The name of a picture or a field keeps its place, and each of its lines begins at the left.
        ...[...s.querySelectorAll('figcaption > :first-child, .form label > span')].filter((e) => { r.selectNodeContents(e); return [...r.getClientRects()].some((line) => line.left > e.getBoundingClientRect().left + 2) }),
        ...[...s.querySelectorAll(':scope > .sec')].filter((e) => innerWidth >= 900 && !e.closest('[data-ground="stone"]') && Math.abs(e.getBoundingClientRect().left - margin) > 2),
      ].map((e) => `“${e.textContent || e.className}” in ${s.getAttribute('data-block')}`)) }
    })
    if (!set) fail('nothing on this page stands in the middle or at the end')
    if (astray.length) fail(`at ${width} px these do not stand where they belong: ${astray.slice(0, 4).join(', ')}`)
    if (shrunk.length) fail(`at ${width} px these do not have the whole width of their column: ${shrunk.slice(0, 4).join(', ')}`)
    if (jumping.length) fail(`at ${width} px these photographs are smaller than their place until their files have come: ${jumping.slice(0, 4).join(', ')}`)
  }
}

/** Beside the pictures of a piece the words have the whole column, on the narrowest wide screen too, and take none of the room of the pictures. The page is no wider than the window. */
export async function besidePictures(page: Page, url: string, fail: Say) {
  for (const width of [900, 911, 1024, 1366, 1920]) {
    await visit(page, url, width)
    const { whole, inset, words, column, pictures } = await page.evaluate(() => { const [box, h1, gallery] = [document.querySelector('.piece-info')!, document.querySelector('.piece-info h1')!, document.querySelector('.piece-top .gallery')!].map((e) => e.getBoundingClientRect()); return { whole: document.documentElement.scrollWidth, inset: Math.round(h1.left - box.left), words: Math.round(h1.width), column: Math.round(box.width), pictures: Math.round(gallery.width) } })
    if (whole > width) fail(`at ${width} px the page is ${whole} px wide`)
    if (inset > 1 || words < column - 1) fail(`at ${width} px the words beside the pictures have ${words} of the ${column} px of their column`)
    if (pictures < column) fail(`at ${width} px the pictures have ${pictures} px, and the words beside them ${column}`)
  }
}

/** The words of a headline stay whole, also on the narrowest phone, and so do the names of collections, however many there are. */
export async function wholeWords(page: Page, url: string, fail: Say) {
  for (const width of [280, 320, 900, 1280, 1440]) {
    await visit(page, url, width)
    const broken = await page.evaluate(() => [...document.querySelectorAll('main :is(h1, h2, h3)')].flatMap((h) => {
      const node = h.firstChild, r = document.createRange()
      return node?.nodeType !== 3 ? [] : [...node.textContent!.matchAll(/\S+/g)].filter((w) => { r.setStart(node, w.index); r.setEnd(node, w.index + w[0].length); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1 }).map((w) => w[0])
    }))
    if (broken.length) fail(`at ${width} px these words are broken in two: ${broken.slice(0, 5).join(', ')}`)
  }
}

/**
 * Every title has room for a word as long as "Thirumangalyam", on the narrowest phone and on a small laptop, where a list has the least.
 * The word is put in its place for the moment of measuring. The names of people, two in a row on a phone, are asked on the laptop only.
 */
export async function roomForWords(page: Page, url: string, fail: Say) {
  for (const width of [320, 900]) {
    await visit(page, url, width)
    const narrow = await page.evaluate(() => [...document.querySelectorAll('main :is(h1, h2, h3):not(.vh)')].filter((h) => innerWidth >= 900 || !h.closest('.people')).flatMap((h) => {
      const was = h.textContent!.trim(), r = document.createRange()
      h.textContent = 'Thirumangalyam'
      r.selectNodeContents(h)
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1 ? [`“${was.slice(0, 40)}” (${Math.round(h.getBoundingClientRect().width)} px)`] : []
    }))
    if (narrow.length) fail(`at ${width} px a long word would be broken in two in the place of ${narrow.slice(0, 5).join(', ')}`)
  }
}

/** The page for an address that is not there offers one way home, not two beneath each other. */
export async function oneWayHome(page: Page, url: string, fail: Say) {
  await visit(page, url, 390)
  const ways = await page.locator(':is(main a[href="/"], .back-home):visible').allInnerTexts()
  if (ways.length !== 1) fail(`the page offers ${ways.length} ways home: ${ways.map((w) => `“${w.replace(/\s+/g, ' ').trim()}”`).join(', ')}`)
}

/** A price is set in one typeface, its rupee sign too. That of the device is heavier than the thin figures beside it. */
export async function oneFace(page: Page, url: string, fail: Say) {
  await visit(page, url, 390)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument'), { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.price' })
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
  if (fonts.length !== 1) fail(`the price is set in ${fonts.length} typefaces: ${fonts.map((f) => f.familyName).join(', ')}`)
}

/** A number and what belongs to it stand on one line: "2 weeks", "4.2 g", "10:00 to 19:00", a telephone number, a town and its code. The narrow cells of a table may break, and so may a year told in words, "2006 to 2010", whose letters are large. */
export async function keptTogether(page: Page, url: string, fail: Say) {
  for (const width of [320, 390, 820, 1366]) {
    await visit(page, url, width)
    const apart = await page.evaluate(() => {
      const found: string[] = [], texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), r = document.createRange()
      while (texts.nextNode()) {
        const node = texts.currentNode, text = node.textContent ?? ''
        if (node.parentElement?.closest('table, .years .words')) continue
        for (const m of text.matchAll(/\d(?=(\s(?:to\s)?(?:\d|%|(?:g|ct|mm|cm|karat|weeks?|days?|months?|years?|pieces?)\b)))|[a-z](?=(\s\d{6}\b))/gi)) {
          const end = m.index + 1 + (m[1] ?? m[2]).length
          r.setStart(node, m.index); r.setEnd(node, end)
          if (new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size > 1) found.push(text.slice(Math.max(0, m.index - 9), end + 5).trim())
        }
      }
      return found
    })
    if (apart.length) fail(`at ${width} px a number is parted from what belongs to it: ${apart.slice(0, 5).map((w) => `“${w}”`).join(', ')}`)
  }
}

/** The parts of an article follow one another as closely as paragraphs and pictures do: 32 px, and 44 before a heading. The number of a source stands beside its first line. */
export async function toldClosely(page: Page, url: string, fail: Say) {
  for (const width of [390, 1366]) {
    await visit(page, url, width)
    const { parts, late } = await page.evaluate(() => ({
      parts: [...document.querySelectorAll('article[data-kind="article"] section[data-block]')].map((s) => {
        const b = s.getBoundingClientRect(), c = getComputedStyle(s), first = s.querySelector('.sec') ?? s.querySelector('.richtext > :first-child')
        return { what: s.getAttribute('data-block'), band: /tone-/.test(s.className), room: first?.matches('h2, h3') ? 44 : 32, top: b.top + parseFloat(c.paddingTop), bottom: b.bottom - parseFloat(c.paddingBottom) }
      }),
      late: [...document.querySelectorAll('.sources li')].filter((li) => {
        const lines = document.createRange(), mark = document.createElement('i')
        lines.selectNodeContents(li)
        const first = lines.getClientRects()[li.querySelector('a') ? 1 : 0] ?? lines.getClientRects()[0]
        mark.textContent = '\u200b'; li.prepend(mark)
        const off = mark.getBoundingClientRect().top - first.top; mark.remove()
        return off > 12
      }).length,
    }))
    if (parts.length < 2) fail('there is no article of several parts here')
    parts.slice(1).forEach((p, i) => { const gap = Math.round(p.top - parts[i].bottom); if (!p.band && !parts[i].band && Math.abs(gap - p.room) > 1) fail(`at ${width} px ${gap} px lie between ${parts[i].what} and ${p.what} of an article instead of ${p.room}`) })
    if (late) fail(`at ${width} px the number of ${late} source(s) stands beside a later line than the first`)
  }
}

/** On a page of many questions each is a line to press, with the keyboard too, and only the first of a group is open. From three groups on, links lead to their headings, which come to stand beneath the bar. On paper every answer is there. */
export async function linesToPress(page: Page, url: string, fail: Say) {
  for (const width of [390, 1366]) {
    await visit(page, url, width)
    const groups = await page.evaluate(() => [...document.querySelectorAll('main .questions')].map((g) => [...g.querySelectorAll('details')].map((d) => d.open)))
    if (!groups.length || groups.some((g) => g.some((open, i) => open !== (i === 0)))) { fail(`at ${width} px the answers are not closed except the first of each group`); continue }
    const links = await page.locator('[data-block="jumps"] a').all()
    if (links.length !== (groups.length > 2 ? groups.length : 0)) fail(`at ${width} px ${links.length} links lead to ${groups.length} groups of questions`)
    if (new Set(await Promise.all(links.map((l) => l.getAttribute('href')))).size !== links.length) fail('two links lead to the same group of questions')
    for (const link of links) {
      await link.click(); await page.waitForTimeout(150)
      const at = await page.evaluate(() => ({ heading: document.querySelector(':target .sec')?.getBoundingClientRect().top ?? -1, bar: document.querySelector('.bar.top')!.getBoundingClientRect().bottom, end: innerHeight - 140 }))
      if (at.heading < at.bar || at.heading > at.end) fail(`at ${width} px the link “${await link.innerText()}” does not lead to its heading, which stands at ${Math.round(at.heading)}`)
    }
    const next = page.locator('main .questions details:not([open]) summary').first()
    await next.focus(); await page.keyboard.press('Enter')
    if (!(await page.evaluate(() => (document.activeElement?.parentElement as HTMLDetailsElement).open))) fail(`at ${width} px the keyboard does not open an answer`)
    await page.emulateMedia({ media: 'print' })
    const shut = await page.evaluate(() => [...document.querySelectorAll('main .questions details')].filter((d) => d.getBoundingClientRect().height < d.firstElementChild!.getBoundingClientRect().height + 20).length)
    if (shut) fail(`printed, ${shut} answers are missing`)
    await page.emulateMedia({ media: null })
  }
}

/** What stands at the two ends of a comparison is written beneath them, not only read aloud. */
export async function bothEnds(page: Page, url: string, fail: Say) {
  for (const width of [390, 1366]) {
    await visit(page, url, width)
    const all = await page.evaluate(() => [...document.querySelectorAll('main .compare')].map((c) => {
      const b = c.getBoundingClientRect(), ends = [...(c.nextElementSibling?.matches('.ends') ? c.nextElementSibling.children : [])].map((e) => ({ words: e.textContent, box: e.getBoundingClientRect() }))
      return { name: c.querySelector('input')?.getAttribute('aria-label') ?? '', words: ends.map((e) => e.words), off: ends.length === 2 ? Math.max(Math.abs(ends[0].box.left - Math.max(b.left, 22)), Math.abs(ends[1].box.right - Math.min(b.right, innerWidth - 22))) : 0, below: (ends[0]?.box.top ?? 0) - b.bottom }
    }))
    if (!all.length) fail('there is no comparison here')
    for (const c of all) if (c.words.length !== 2 || !c.words.every((w) => w && c.name.includes(w)) || c.off > 60 || c.below < 4 || c.below > 20) fail(`at ${width} px “${c.name}” does not say beneath its pictures, at either end, what they are. It says: ${c.words.join(', ') || 'nothing'}`)
  }
}

/** On a wide screen a photograph by itself is no taller than the window, so that it is seen whole. */
export async function seenWhole(page: Page, url: string, fail: Say) {
  for (const [width, height] of [[900, 700], [1366, 768], [1920, 1080]]) {
    await visit(page, url, width, height)
    const all = await page.evaluate(() => [...document.querySelectorAll('main .natural')].filter((e) => !e.closest('.bleed, .photos')).map((e) => e.getBoundingClientRect().height))
    if (!all.length) fail('no photograph stands by itself here')
    for (const h of all) if (h > height * 0.87) fail(`at ${width}×${height} a photograph by itself is ${Math.round(h)} px high`)
  }
}

/**
 * A photograph is fetched as large as it is shown. Smaller, and it is soft: a phone, a tablet and a sharp laptop need two points for
 * each pixel, another screen those it has, also of a photograph whose sides are cut off by its frame. Two sizes larger, and somebody
 * on a slow line waits for points that nobody sees.
 */
export async function asLargeAsShown(page: Page, url: string, fail: Say) {
  let seen = 0
  for (const [width, height, points] of [[390, 844, 3], [820, 1180, 2], [1366, 768, 1], [1440, 900, 2], [1920, 1080, 1]] as const) {
    const ctx = await page.context().browser()!.newContext({ viewport: { width, height }, deviceScaleFactor: points }), eye = await ctx.newPage()
    await eye.goto(url, { waitUntil: 'load' })
    // Which copy is fetched is settled as soon as a picture comes near. It need not have arrived.
    const all = await eye.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)) }
      return [...document.querySelectorAll<HTMLImageElement>('main .media img')].flatMap((i) => {
        const at = i.getBoundingClientRect(), own = Number(i.getAttribute('width')), got = Number(new URL(i.currentSrc || location.href).searchParams.get('w'))
        return got && own && at.width ? [{ own, got, needs: Math.max(at.width, (at.height * own) / Number(i.getAttribute('height'))), where: i.closest('[data-block]')?.getAttribute('data-block') ?? i.closest('.media')!.parentElement!.className }] : []
      })
    })
    await ctx.close()
    seen += all.length
    const wrong = new Set<string>()
    for (const { own, got, needs, where } of all) {
      const least = needs * Math.min(points, 2) * 0.95, sizes = [640, 828, 1200, 1440, 1920]
      if (got < Math.min(least, own, 1920)) wrong.add(`${where} ${got} instead of ${Math.round(least)}, so it is soft`)
      else if (sizes.filter((s) => s < got && s >= needs * points).length > 1) wrong.add(`${where} ${got} instead of ${Math.round(needs * points)}, for nothing`)
    }
    if (wrong.size) fail(`at ${width} px, with ${points} points to a pixel, these photographs are not fetched as large as they are shown: ${[...wrong].join('; ')}`)
  }
  if (!seen) fail('no photograph stands here')
}

/** Address, hours, number and buttons of the boutiques beside each other stand on the same lines, however long one address is. So do those in the foot. */
export async function onOneLevel(page: Page, url: string, fail: Say) {
  for (const width of [900, 1366]) {
    await visit(page, url, width)
    const rows = await page.evaluate(() => [...document.querySelectorAll('main .place + .place, .foot-places address + address')].map((b) => [b.previousElementSibling!, b].map((p) => [...p.children].map((c) => Math.round(c.getBoundingClientRect().top)))))
    if (!rows.length) fail('there are no two boutiques here')
    for (const [a, b] of rows) if (Math.abs(a[0] - b[0]) < 2 && a.some((top, i) => i in b && Math.abs(top - b[i]) > 1)) fail(`at ${width} px the lines of two boutiques stand at ${a.join(', ')} and at ${b.join(', ')}`)
  }
}

/** A date of the house stands on one line, in figures or in words, and does not run into the one beside it. Only a range may take two, "2006 to" and "2010", and never breaks within a year. */
export async function yearsWhole(page: Page, url: string, fail: Say) {
  for (const width of [390, 900, 1366, 1920]) {
    await visit(page, url, width)
    const broken = await page.evaluate(() => [...document.querySelectorAll('main .years b')].filter((b) => { const text = b.firstChild!, r = document.createRange(); return [...b.textContent!.matchAll(/ to /.test(b.textContent!) ? /\S+/g : /.+/g)].some((m) => { r.setStart(text, m.index); r.setEnd(text, m.index + m[0].length); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1 || r.getBoundingClientRect().right > b.parentElement!.getBoundingClientRect().right + 8 }) }).map((b) => b.textContent))
    if (broken.length) fail(`at ${width} px these dates break where they should not, or run into the next one: ${broken.join(', ')}`)
  }
}

/** The title of a policy, the first thing beneath the dark bar, has the room of every first thing. */
export async function beneathBar(page: Page, url: string, fail: Say) {
  for (const [width, room] of [[390, 44], [1366, 72]]) {
    await visit(page, url, width)
    const is = await page.evaluate(() => Math.round(document.querySelector('main h1')!.getBoundingClientRect().top - document.querySelector('.bar.top')!.getBoundingClientRect().bottom))
    if (is < room - 1) fail(`at ${width} px the title has ${is} px of room beneath the bar instead of ${room}`)
  }
}

/**
 * What the accessibility engine finds on the page as it stands, a line for each kind of fault. For it the bar at the head and
 * the buttons at the foot take their own places in the page: a row that slips beneath one of them for a moment is no small
 * target, and what lies there would not be looked at.
 */
export async function barriers(page: Page) {
  await page.evaluate(() => { for (const bar of document.querySelectorAll<HTMLElement>('.bar, .dock')) bar.style.position = 'static' })
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  return violations.map((v) => `${v.id} (${v.impact}): ${v.help}. ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join('; ')}`)
}
