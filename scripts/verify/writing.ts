import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { devices, type BrowserContextOptions, type Locator, type Page, type Route } from '@playwright/test'
import sharp from 'sharp'
import { LIMITS, MB } from '../../src/lib/fileKinds'
import { check, openChromium, sleep, until } from './lib'
import { settle, workbench } from './templates'

type Entry = Record<string, unknown> & { id: number }
type Data = Record<string, unknown> & { '@type'?: string }

/** A photograph that can be told from every other at a glance: it has as many circles as its number says. */
const photograph = (n: number, w = 1600, h = 1200) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="hsl(${(n * 47) % 360} 35% 42%)"/>${Array.from({ length: n }, (_, i) => `<circle cx="${((i % 5) + 0.5) * (w / 5)}" cy="${(Math.floor(i / 5) + 0.5) * (h / 4)}" r="${w / 14}" fill="hsl(${(n * 47 + 180) % 360} 60% 80%)"/>`).join('')}</svg>`)).jpeg({ quality: 82 }).toBuffer()

/** What stands on a page from top to bottom, as somebody sees it: its words, and every picture and film by what is said about it. */
const standing = (page: Page) => page.evaluate(() => {
  const all = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  let out = ''
  for (let n = all.nextNode(); n; n = all.nextNode()) {
    const e = (n instanceof Element ? n : n.parentElement) as HTMLElement
    if (!e.checkVisibility() || e.closest('script, style, noscript')) continue
    out += n.nodeType === 3 ? n.textContent : e.tagName === 'IMG' ? ` [${(e as HTMLImageElement).alt}] ` : e.tagName === 'VIDEO' ? ` [film ${e.getAttribute('aria-label')}] ` : ' '
  }
  return out.replace(/\s+/g, ' ')
})
/** What is wrong with a text: the first of these parts that is not there or not after the one before it. Parts that are given together follow each other, and nothing else may stand between them. */
const wrongIn = (text: string, parts: (string | string[])[]) => {
  let at = 0
  for (const part of parts) for (const [i, p] of [part].flat().entries()) {
    const is = text.indexOf(p, at), between = is < 0 ? '' : text.slice(at, is).trim()
    if (is < 0) return `“${p}” is not there, or not where it was written`
    if (i && between) return `before “${p}” stands “${between.slice(0, 100)}”, which nobody has written`
    at = is + p.length
  }
}
const picture = (n: number, caption = `Caption of picture ${n}`) => [`[Library picture ${n}]`, caption]

/**
 * An article and a bridal story, written from beginning to end as somebody in the boutique writes them: at a desk with the mouse
 * and the keyboard, and on a telephone by finger, with half of its screen under its own keyboard. Then both are read on the site,
 * changed, and taken down. The interface for programs only puts there what these journeys are not about, looks what was stored,
 * and takes everything away again.
 */
export async function writingJourneys(base: string, admin: { email: string; password: string }, shotsDir: string) {
  await check('admin-writing', 'An article and a bridal story, written through the screens and read on the site', async ({ fail, note }) => {
    const browser = await openChromium(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-writing-')), { auth, post, send } = await workbench(base, admin)
    fs.mkdirSync(shotsDir, { recursive: true })
    const ask = async <T = Entry>(address: string) => (await (await fetch(base + address, { headers: auth })).json()) as T
    const file = async (name: string, bytes: Buffer | string) => { fs.writeFileSync(`${tmp}/${name}`, bytes); return `${tmp}/${name}` }
    const status = async (address: string) => (await fetch(base + address)).status, html = async (address: string) => (await fetch(base + address)).text()

    /** One of them at a screen, and what a hand does there. */
    const somebody = async (what: string, screen: BrowserContextOptions) => {
      const ctx = await browser.newContext(screen), page = await ctx.newPage(), { width, height } = screen.viewport!, finger = Boolean(screen.hasTouch)
      // On an iPhone the admin holds the page behind a window in a way of its own. So this telephone says that it is one.
      if (finger) await ctx.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'iPhone' }))
      page.setDefaultTimeout(15000)
      page.on('pageerror', (e) => fail(`${what}: a script of the admin stopped: ${String(e).slice(0, 300)}`))
      const windows = page.locator('dialog[open]'), top = () => windows.last()
      let strayed = false
      /** Where a step cannot be done the journey ends. It says which step that was, and keeps a picture of the screen. */
      const step = async (does: string, fn: () => Promise<unknown>) => {
        try { await fn() } catch (e) {
          await page.screenshot({ path: `${shotsDir}/admin-writing-${what.replace(/\W+/g, '-').toLowerCase()}.png` }).catch(() => {})
          const why = String((e as Error).message).replace(/\u001b\[[0-9;]*m/g, '').split('\n').map((l) => l.replace(/^[\s-]+/, '')), more = why.find((l) => l.includes('intercepts pointer events')) ?? why.find((l) => l.startsWith('waiting for'))
          throw new Error(`${what}: this could not be done: ${does}. ${[why[0], more].filter(Boolean).join(' ').slice(0, 500)}`)
        }
        if (!finger || strayed) return
        // A telephone counts as its own width whatever makes the page wider, so that is compared with the screen.
        const [scale, wider] = await page.evaluate((screen) => [visualViewport!.scale, document.documentElement.scrollWidth - screen], width)
        if ((strayed = scale !== 1 || wider > 1)) fail(`${what}: after “${does}” the page is ${scale !== 1 ? `enlarged ${scale} times` : `${wider} px wider than the screen`}`)
      }
      /** The telephone's own keyboard covers the lower half of its screen for as long as the cursor stands in a box. */
      const keyboard = async () => { if (finger) await page.setViewportSize({ width, height: (await page.evaluate(() => Boolean(document.activeElement?.matches('input:not([type="checkbox"], [type="radio"], [type="file"]), textarea, [contenteditable="true"]')))) ? 480 : height }) }
      /** A page is there a while before the scripts that answer it, and what is pressed in between is lost. */
      const listens = (box: Locator) => until(() => box.evaluate((e) => { for (let x: Element | null = e; x; x = x.parentElement) if (Object.keys(x).some((k) => k.startsWith('__reactProps'))) return true; return false }).catch(() => false), 15000, 50)
      /** No hand is at the next button within a third of a second, so what only a machine is fast enough for is not tried here. A press within a twentieth of a second after a line was let go counts for the dragging, for example, and does nothing. */
      let last = 0
      const rest = () => sleep(last + 300 - Date.now())
      /** How much of the screen above and below its middle answers for a button, and not for what stands beside it. A finger needs 44 px, and a line that runs along its edge may take a few of them. */
      const low = new Map<string, number>(), measure = async (box: Locator) => {
        const found = await box.evaluate((e) => {
          if (!e.matches('button, a.btn')) return null
          e.scrollIntoView({ block: 'nearest', behavior: 'instant' })
          const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, own = (d: number) => { const at = document.elementFromPoint(x, y + d); return !at || at === e || e.contains(at) }
          // What lies behind a bar just now is measured the next time.
          if (!own(0) || !own(r.height / 2 - 2) || !own(2 - r.height / 2)) return null
          const reach = (way: number) => { let d = 0; while (d < 22 && own(way * (d + 1))) d++; return d }
          return { name: (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 40), high: reach(-1) + reach(1) }
        }).catch(() => null)
        if (found && found.high < 40) low.set(found.name, found.high)
      }
      const press = async (box: Locator) => { await box.waitFor(); await listens(box); await rest(); if (finger) { await measure(box); await box.tap(); await keyboard() } else await box.click(); last = Date.now() }
      let small = false
      const write = async (box: Locator, words: string, instead = false) => {
        await press(box)
        if (finger && !small && (small = (await box.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) < 16)) fail(`${what}: the letters in the box for “${words}” are smaller than 16 px. An iPhone enlarges the page there, and leaves it enlarged`)
        if (instead) await page.keyboard.press('Control+a')
        await page.keyboard.type(words, { delay: 5 }); last = Date.now()
        const is = await box.evaluate((e) => (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement ? e.value : (e as HTMLElement).innerText))
        if (!is.includes(words)) throw new Error(`Of “${words}” only “${is}” came into the box.`)
      }
      /** A day opens a calendar. At a desk it is closed with Escape, on a telephone with the key that ends a line. */
      const day = async (box: Locator, words: string) => { await write(box, words); await key(finger ? 'Enter' : 'Escape'); if (!(await until(async () => !(await page.locator('.react-datepicker-popper').count()), 5000, 50))) throw new Error('The calendar stays open.') }
      const pick = async (box: Locator, words: string) => { const option = page.locator('.rs__option', { hasText: words }).first(); if (!(await page.locator('.rs__option').count())) await press(box.locator('.rs__control').first()); await press(option) }
      const choose = async (button: Locator, files: string[]) => { const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 60000 }), press(button)]); await chooser.setFiles(files) }
      /** Until the next page is there the one before it can still be pressed, and it has links of the same name. */
      const goes = async (link: Locator, to: RegExp) => { await press(link); await page.waitForURL(to, { timeout: 30000 }) }
      let stood = 0, jumped = false
      const stands = () => page.evaluate(() => Math.round(scrollY))
      const opens = async (button: Locator) => {
        const before = await windows.count(); await button.scrollIntoViewIfNeeded(); if (!before) stood = await stands()
        await press(button); if (!(await until(async () => (await windows.count()) > before, 15000, 50))) throw new Error('No window opened.')
      }
      const closes = async (button: Locator) => {
        const before = await windows.count(); await press(button); if (!(await until(async () => (await windows.count()) < before, 40000, 50))) throw new Error('The window stays open.')
        await keyboard(); let now = stood
        // Whoever has chosen a photograph goes on where it was for, and has not to look for that place again. To a new section the admin goes down by itself.
        if (!jumped && before === 1 && (jumped = !(await until(async () => (now = await stands()) > stood - 300, 2000, 50)))) fail(`${what}: a window was closed, and the page beneath it stands at ${now} px. When the window was opened it stood at ${stood} px`)
      }
      /** Nobody works at the edge of the screen: there the bar with the buttons lies over the page, and a line that is dragged there makes it run. */
      const middle = (box: Locator) => box.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const inside = (button: string | RegExp) => top().getByRole('button', { name: button }).filter({ visible: true }).last()
      /** What is written for several files is nowhere else until they are saved, so every way out of their window has to ask first. */
      const stays = async (way: string) => { if (!(await until(() => inside(/stay/i).isVisible(), 5000, 50))) throw new Error(`${way} left the window without a question, and what was written for the photographs is gone.`); await closes(inside(/stay/i))
        // The cursor comes back into its box. With everything in it chosen, the next letter would take the place of all the words.
        const chosen = () => page.evaluate(() => { const e = document.activeElement as HTMLInputElement; return !e?.matches('dialog[open] input, dialog[open] textarea') ? 'no box' : e.value && e.selectionStart === 0 && e.selectionEnd === e.value.length ? 'all' : '' })
        if (!(await until(async () => !(await chosen()), 3000, 50))) throw new Error(`${way}, and “Stay on this page”: ${(await chosen()) === 'all' ? 'everything in the box is chosen, and the next letter wipes it out' : 'the cursor is not back in the box'}.`) }
      const row = (name: string) => top().locator('tbody tr', { hasText: name })
      /** The button that takes what was ticked is in sight at the last picture of the list and at the first, where the list goes on behind it. */
      const takeTicked = async (n: number) => {
        const button = inside(`Select ${n}`), lines = top().locator('tbody tr')
        for (const line of [lines.last(), lines.first()]) { await line.scrollIntoViewIfNeeded(); const at = await button.boundingBox(); if (!at || at.y < 0 || at.y + at.height > page.viewportSize()!.height) throw new Error('The button that takes the pictures that were ticked is out of sight.') }
        await closes(button)
      }
      /** Takes one entry out of the library, or out of another list. */
      const take = async (button: Locator, name: string) => { await opens(button); await closes(row(name).locator('button, a').first()) }
      const type = async (words: string) => { await page.keyboard.type(words, { delay: 15 }); last = Date.now() }
      const key = async (...keys: string[]) => { for (const k of keys) { await rest(); await page.keyboard.press(k); last = Date.now() } }
      const messages = page.locator('[data-sonner-toast][data-visible="true"]:not([data-removed="true"])'), cross = messages.first().locator('[data-close-button]')
      const hush = async () => { await until(async () => { const some = await messages.count(); if (some) await (finger ? cross.tap({ timeout: 2000 }) : cross.click({ timeout: 2000 })).catch(() => {}); return !some }, 20000, 50); await keyboard() }
      /** What the admin says to something that is done. Whoever has read a message closes it with its cross. */
      const hears = async (does: () => Promise<unknown>, ...what: RegExp[]) => {
        await hush(); await does()
        let said = ''
        await until(async () => { said = (await messages.allInnerTexts()).join(' | ').replace(/\s+/g, ' ') || said; return what.every((w) => w.test(said)) }, 40000, 100)
        await hush(); return said || 'nothing'
      }
      const publish = () => hears(() => press(page.locator('#action-save')), /success|cannot|not /i)
      /** Until the site has answered the boxes are locked, and then a text is drawn anew. */
      const publishes = async () => {
        const said = await publish()
        if (!/Updated successfully/.test(said)) throw new Error(`“Publish changes” was answered with: ${said}`)
        if (!(await until(() => page.locator('#field-title').isEnabled(), 15000, 50))) throw new Error('It is published, and the boxes stay locked.')
      }
      /** Takes a line by its six dots to another place. Where it lands wrong it is taken again, as anybody would. A finger rests on the dots first, because one that moves at once pushes the page. */
      const move = async (lines: Locator, name: string, place: number) => {
        const line = (i: number) => lines.nth(i).locator('.kd-row, .blocks-field__block-pill').first(), grip = (i: number) => lines.nth(i).locator('.collapsible__drag').first()
        const at = async () => { for (let i = await lines.count(); i--; ) if ((await line(i).innerText()).trim() === name) return i; return -1 }
        /** The one that stands there makes room, and only then is the other let go. */
        const room = () => until(() => lines.nth(place).evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).f !== 0), 2000, 30)
        for (let tries = 0; tries < 3; tries++) {
          const taken = grip(await at())
          await listens(taken); await middle(grip(place)); await taken.hover({ trial: true })
          const from = (await taken.boundingBox())!, to = (await grip(place).boundingBox())!, x = from.x + from.width / 2, y = from.y + from.height / 2, end = to.y + to.height / 2
          if (finger) {
            const cdp = await ctx.newCDPSession(page), touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] })
            await touch('touchStart', y); await sleep(350)
            for (let k = 1; k <= 12; k++) { await touch('touchMove', y + ((end - y) * k) / 12); await sleep(30) }
            await room(); await touch('touchEnd'); await cdp.detach()
          } else {
            await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + Math.sign(end - y) * 12, { steps: 4 }); await page.mouse.move(x, end, { steps: 14 })
            await room(); await page.mouse.up()
          }
          last = Date.now()
          if (await until(async () => (await at()) === place, 2500, 50)) return
        }
        throw new Error(`“${name}” was taken by its dots three times and is still not in place ${place + 1}.`)
      }
      /** Adds a section of a kind at the end, and gives it back. */
      const section = async (kind: string) => {
        const n = await page.locator('[id^="layout-row-"]').count()
        await opens(page.getByRole('button', { name: /add section/i }).last()); await closes(top().locator('button', { hasText: new RegExp(`^${kind}$`) }).first())
        const it = page.locator(`#layout-row-${n}`); await it.waitFor(); return it
      }
      /** Opened again, an entry shows its sections folded. */
      const unfold = async (n: number, what: Locator) => {
        const head = page.locator(`#layout-row-${n} .collapsible__toggle`).first(); await head.waitFor()
        if (await head.evaluate((e) => e.classList.contains('collapsible__toggle--collapsed'))) await press(head)
        await what.waitFor()
      }
      /** What several photographs have in common is written once: the same provenance, source and day for every one, and whatever else is given here. */
      const allTheSame = async (alt?: string) => {
        await opens(inside('The same for all'))
        for (const box of [...(alt ? ['Alt text'] : []), 'Provenance', 'Photographer or source', 'Date made']) await pick(top(), box)
        if (alt) await write(top().locator('#field-alt'), alt)
        await press(top().locator('label[for^="field-provenance-original"]')); await write(top().locator('#field-source'), 'The house'); await day(top().locator('#field-takenOn input'), '05/03/2026')
        if (!(await top().getByText(/Change all \d+ at once/).isVisible())) throw new Error('What was to close the calendar closed the window, with everything that was written in it.')
        await closes(inside('Apply changes'))
      }
      await ctx.addCookies([{ name: 'payload-token', value: auth.authorization.slice(4), url: base }])
      await page.goto(base + '/admin'); await page.locator('.kd').waitFor({ timeout: 40000 })
      return { low, ctx, page, windows, top, step, press, goes, write, day, pick, choose, opens, closes, inside, row, take, takeTicked, type, key, hears, hush, publish, publishes, move, middle, stays, section, unfold, allTheSame }
    }
    type Hands = Awaited<ReturnType<typeof somebody>>

    /** The page as somebody reads it, on a telephone and at a desk: every part where it was written, every picture there, every film with its still, and playing. */
    const read = async (what: string, address: string, parts: (string | string[])[], also: (page: Page, data: Data[]) => Promise<unknown>) => {
      if (!(await until(async () => (await status(address)) === 200, 15000, 300))) return fail(`${what} was published, and there is nothing at ${address}`)
      for (const width of [390, 1440]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } }), where = `${what} at ${width} px`
        await page.goto(base + address)
        const never = await settle(page), wrong = wrongIn(await standing(page), parts)
        await page.screenshot({ path: `${shotsDir}/admin-writing-${what.replace(/\W+/g, '-').toLowerCase()}-${width}.png`, fullPage: true })
        // The words about a picture can be right and the picture another one. And what is said beneath it is said again where it is seen large.
        const mixed = await page.evaluate(() => {
          const plain = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim()
          const files = [...document.querySelectorAll<HTMLImageElement>('main img')].flatMap((i) => { const [, kind, n] = /^(Library picture|From the telephone) (\d+)$/.exec(i.alt) ?? []; return n && !decodeURIComponent(i.currentSrc).includes(kind === 'Library picture' ? `library-${n.padStart(2, '0')}` : `IMG_300${n}`) ? [`“${i.alt}” is said of the file ${decodeURIComponent(i.currentSrc).match(/file\/([^&]+)/)?.[1]}`] : [] })
          const large = [...document.querySelectorAll<HTMLElement>('main figure [data-zoom]')].flatMap((z) => { const alt = z.querySelector('img')!.alt, want = plain(z.closest('figure')!.querySelector('figcaption span')?.textContent) || plain(alt), file = z.querySelector('img')!.currentSrc.match(/url=([^&]+)/)?.[1]; return plain(z.dataset.caption) !== want ? [`seen large, “${alt}” has the words “${plain(z.dataset.caption)}”, and beneath it on the page stands “${want}”`] : !file || !z.dataset.zoom!.includes(file) ? [`seen large, “${alt}” is another picture`] : [] })
          return [...files, ...large]
        })
        if (mixed.length) fail(`${where}: pictures and their words are mixed up: ${mixed.slice(0, 3).join('; ')}`)
        if (never.length) fail(`${where}: pictures never came: ${never.join(', ')}`)
        if (wrong) fail(`${where}: ${wrong}`)
        const [plays, still] = await page.evaluate(async () => {
          const v = document.querySelector<HTMLVideoElement>('main video')
          if (!v) return [false, false]
          v.muted = true; await v.play().catch(() => {}); for (let i = 0; i < 80 && !v.currentTime; i++) await new Promise((r) => setTimeout(r, 100))
          return [v.currentTime > 0, Boolean(v.poster) && (await fetch(v.poster)).ok]
        })
        if (!plays) fail(`${where}: the film does not play`)
        if (!still) fail(`${where}: the film has no still`)
        if (width === 390) await also(page, await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => JSON.parse(s.textContent!))))
        await page.close()
      }
    }

    let filmIs = (_: string) => {}
    const film = new Promise<string>((done) => { filmIs = done })
    const IN_COMMON = 'A necklace on a stand'
    const photographs = async ({ page, windows, top, step, press, goes, write, day, choose, opens, closes, inside, take, key, hears, stays, allTheSame }: Hands) => {
      await step('send a film, and give it its still', async () => {
        await goes(page.locator('#card-media a.card__click'), /\/media/); await goes(page.getByRole('link', { name: /create new/i }).first(), /\/media\/create/)
        await choose(page.getByRole('button', { name: 'Choose from this device' }), [await file('At the bench.webm', fs.readFileSync('scripts/verify/film.webm'))])
        await write(page.locator('#field-alt'), 'Hands at the bench'); await press(page.locator('label[for^="field-provenance-original"]')); await write(page.locator('#field-source'), 'The house'); await day(page.locator('#field-takenOn input'), '05/03/2026')
        await hears(() => press(page.locator('#action-save')), /success/)
        await take(page.locator('#field-poster .upload__listToggler'), 'library-01'); await hears(() => press(page.locator('#action-save')), /success/)
        const [kept] = (await ask<{ docs: Entry[] }>('/api/media?depth=1&where[filename][like]=At the bench')).docs
        if ((kept?.poster as Entry | undefined)?.alt !== 'Library picture 1' || !kept.readyToPublish) throw new Error(`Stored is: ${JSON.stringify([kept?.filename, kept?.poster, kept?.readyToPublish])}`)
        filmIs('Hands at the bench')
      })
      const ten = await Promise.all(Array.from({ length: 10 }, async (_, i) => file(`IMG_20${String(i + 1).padStart(2, '0')}.jpg`, await photograph(i + 1))))
      const heavy = await file('IMG_2011.jpg', Buffer.concat([await photograph(11), Buffer.alloc(LIMITS.photograph * MB)])), damaged = await file('IMG_2012.jpg', 'These are words and no picture.'), list = await file('price list.txt', 'Words.')
      await step('choose twelve photographs and a list of prices at once', async () => {
        await goes(page.locator('.step-nav a').last(), /\/media(\?|$)/); await opens(page.getByRole('button', { name: 'Upload several at once' }))
        const said = await hears(() => choose(inside('Choose from this device'), [...ten, heavy, damaged, list]), /price list/)
        if (!said.includes('“price list.txt”')) fail(`The photographs at the desk: a list of prices chosen with them is left out, and the admin does not name it. It says: ${said}`)
      })
      await step('give all of them the same words', () => allTheSame(IN_COMMON))
      const alt = top().locator('#field-alt')
      await step('give each of them words of its own', async () => {
        const without: number[] = []
        for (let n = 1; n <= 10; n++) {
          await press(top().locator('.file-selections__fileRow').nth(n - 1))
          // Between two photographs the box is empty for a moment.
          if (!(await until(async () => (await alt.inputValue().catch(() => '')) === IN_COMMON, without.length ? 1000 : 10000, 50))) without.push(n)
          await write(alt, `Necklace number ${n}`, true)
        }
        if (without.length) fail(`The photographs at the desk: words were given to all twelve at once, and these did not get them: number ${without.join(', ')}`)
      })
      await step('press Escape and load the page anew by mistake, and stay both times', async () => {
        await key('Escape'); await stays('Escape')
        let asked = ''
        page.once('dialog', (d) => { asked = d.type(); void d.dismiss().catch(() => {}) })
        await page.evaluate(() => { location.reload() }).catch(() => {})
        if (!(await until(async () => asked, 5000, 50))) throw new Error('The page was loaded anew without a question, and everything written for twelve photographs is gone.')
        if ((await alt.inputValue()) !== 'Necklace number 10') throw new Error('What was written is gone.')
      })
      await step('save them, and leave the two that are refused', async () => {
        const said = await hears(() => press(inside(/^save/i)), /Failed to save 2 files/, /Successfully saved 10 files/, /IMG_2011\.jpg/, /IMG_2012\.jpg/)
        for (const name of [`“IMG_2011.jpg” has ${LIMITS.photograph + 1} MB`, '“IMG_2012.jpg” was not saved']) if (!said.includes(name)) fail(`The photographs at the desk: of twelve, two are refused, and the admin does not say that ${name}. It says: ${said}`)
        const left = await top().locator('.file-selections__fileName').allInnerTexts()
        if (left.join() !== 'IMG_2011.jpg,IMG_2012.jpg') fail(`The photographs at the desk: after saving, only the two refused ones may still wait in the window. There are: ${left.join(', ') || 'none'}`)
        await key('Escape'); await closes(inside(/leave/i)); await until(async () => !(await windows.count()), 5000, 50)
      })
      const { docs } = await ask<{ docs: Entry[] }>('/api/media?limit=50&depth=0&sort=filename&where[filename][like]=IMG_20')
      const kept = docs.map((d) => [d.alt, d.provenance, d.source, String(d.takenOn).slice(0, 10), d.readyToPublish].join(', ')), wrong = ten.map((_, i) => `Necklace number ${i + 1}, original, The house, 2026-03-05, true`).filter((w) => !kept.includes(w))
      if (wrong.length || kept.length !== 10) fail(`The photographs at the desk: ten were saved with words of their own, a source and a day. Not stored like that: ${wrong.join(' | ')}. Stored: ${kept.join(' | ')}`)
    }

    const ANSWER = 'A necklace is strung on silk, knotted between the beads, and closed with a clasp.', WORDS = ['The thread', 'Silk is strong and soft. A necklace of the house is strung on it.', 'What is needed:', 'silk', 'a clasp', 'The clasp closes it.']
    const GALLERY = [picture(5), picture(10), picture(6), picture(7, 'On the third day'), picture(8), picture(9)]
    const article = async ({ page, top, step, press, goes, write, day, pick, opens, closes, inside, row, take, takeTicked, type, key, hears, publishes, move, middle, section, unfold }: Hands) => {
      const text = page.locator('#layout-row-0 .ContentEditable__root'), gallery = page.locator('#field-layout__1__items'), names = () => gallery.locator('.kd-row').allInnerTexts()
      /** A double click on a word chooses it. */
      const word = async (w: string) => {
        const at = await text.evaluate((root, w) => {
          const all = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), r = document.createRange()
          let n = all.nextNode()
          while (n && !n.textContent!.includes(w)) n = all.nextNode()
          n!.parentElement!.scrollIntoView({ block: 'center', behavior: 'instant' })
          r.setStart(n!, n!.textContent!.indexOf(w)); r.setEnd(n!, n!.textContent!.indexOf(w) + w.length)
          const b = r.getBoundingClientRect()
          return [b.x + b.width / 2, b.y + b.height / 2]
        }, w)
        await page.mouse.dblclick(at[0], at[1])
      }
      /** The pictures of a text come a moment after its words. Before they are there, everything beneath them moves. */
      const drawn = async () => { if (!(await until(() => text.locator('.LexicalEditorTheme__upload').evaluateAll((all) => all.length === 2 && all.every((e) => { const i = e.querySelector('img'); return Boolean(i?.complete && i.naturalWidth) })), 15000, 50))) throw new Error('The two pictures in the text do not come.') }
      const bar = (button: string) => page.locator(`.inline-toolbar-popup [data-button-key="${button}"]`)
      await step('begin an article', async () => {
        await goes(page.locator('#card-journal a.card__click'), /\/journal/); await goes(page.getByRole('link', { name: /create new/i }).first(), /\/journal\/\d+/)
        await write(page.locator('#field-title'), 'How a necklace is strung'); await write(page.locator('#field-summary'), 'What happens between the last polish and the clasp.'); await write(page.locator('#field-directAnswer'), ANSWER)
        await take(page.locator('#field-cover .upload__listToggler'), 'library-04')
      })
      const address = page.url(), id = Number(/(\d+)$/.exec(new URL(address).pathname)?.[1])
      await step('write a heading and a line beneath it', async () => {
        await section('Text'); await press(text); await type('/head'); await page.locator('.slash-menu-popup').waitFor(); await key('Enter')
        await type('The thread'); await key('Enter'); await type('Silk is strong and soft. A necklace of the house is strung on it.')
      })
      await step('make a word bold, and link another to a piece', async () => {
        await word('Silk'); await press(bar('bold')); await text.locator('strong', { hasText: 'Silk' }).waitFor()
        await word('strung'); await opens(bar('link')); await press(top().locator('label', { hasText: 'A page of this site' }).first()); await press(top().locator('#field-doc .rs__control')); await type('Test ring'); await press(page.locator('.rs__option', { hasText: 'Test ring' }).first()); await closes(inside(/save/i)); await text.locator('a', { hasText: 'strung' }).waitFor()
      })
      /** What somebody types who looks for a picture. */
      const show = async (name: string) => { await type('/pic'); await opens(page.locator('.slash-menu-popup__item-upload')); await closes(row(name).locator('button, a').first()) }
      await step('put two pictures into the text, with a list between them', async () => {
        await press(text.getByText('The thread')); await key('Control+End', 'Enter'); await show('library-02')
        await type('What is needed:'); await key('Enter'); await type('- silk'); await key('Enter'); await type('a clasp'); await key('Enter', 'Enter')
        await show('library-03'); await type('The clasp closes it.'); await text.locator('.LexicalEditorTheme__upload').nth(1).waitFor()
      })
      await step('fill a gallery with six pictures in one go', async () => {
        await section('Gallery'); await opens(gallery.getByRole('button', { name: 'Choose several from the library' }))
        for (const n of ['05', '06', '07', '08', '09', '10']) await press(row(`library-${n}`).locator('input[type="checkbox"]'))
        await takeTicked(6); if (!(await until(async () => (await names()).join() === [5, 6, 7, 8, 9, 10].map((n) => `Library picture ${n}`).join(), 10000, 100))) throw new Error(`In the gallery stand: ${(await names()).join(', ')}.`)
      })
      await step('take the last picture to the second place, and give another one words of its own', async () => {
        await move(page.locator('[id^="layout-1-items-row-"]'), 'Library picture 10', 1); await press(gallery.locator('.collapsible__toggle').nth(3)); await write(page.locator('#field-layout__1__items__3__caption'), 'On the third day')
      })
      await step('leave the article and open it again', async () => {
        await goes(page.locator('.step-nav a').last(), /\/journal(\?|$)/); await goes(page.locator('tbody tr', { hasText: 'How a necklace is strung' }).locator('a').first(), /\/journal\/\d+/); await unfold(0, text); await unfold(1, gallery)
        const want = ['Library picture 5', 'Library picture 10', 'Library picture 6', 'On the third day', 'Library picture 8', 'Library picture 9'].join(), lost = wrongIn((await text.innerText()).replace(/\s+/g, ' '), WORDS)
        if (lost) throw new Error(`In the text ${lost}.`)
        await drawn()
        if (!(await until(async () => (await names()).join() === want, 10000, 100))) throw new Error(`The gallery is no longer as it was left: ${(await names()).join(', ')}.`)
      })
      const called = await film
      await step('add a film, the author, the day and a question, and publish', async () => {
        await section('Film'); await take(page.locator('#field-layout__2__film .upload__listToggler'), called)
        await press(page.getByRole('button', { name: 'Details', exact: true })); await pick(page.locator('#field-author'), 'Test Author'); await day(page.locator('#field-publishedOn input'), '05/03/2026'); await pick(page.locator('#field-faqs'), 'Is this a test question?')
        await publishes()
      })
      const site = `/journal/${(await ask(`/api/journal/${id}?depth=0`)).slug}`
      await read('The article', site, ['How a necklace is strung', 'Test Author', '5 March 2026', [...picture(4), ANSWER, WORDS[0], WORDS[1], ...picture(2), ...WORDS.slice(2, 5), ...picture(3), WORDS[5], ...GALLERY.flat(), `[film ${called}]`], ['Is this a test question?', 'Yes, it is one.']], async (page, data) => {
        const of = (type: string) => data.find((d) => d['@type'] === type), post = of('BlogPosting') as { author?: { name?: string }; datePublished?: string } | undefined
        if (post?.author?.name !== 'Test Author' || !post.datePublished?.startsWith('2026-03-05')) fail(`The article: search engines are told of the author “${post?.author?.name}” and the day “${post?.datePublished}”, and not of Test Author and 5 March 2026`)
        if (of('VideoObject')?.name !== called) fail('The article: search engines are not told of its film')
        for (const [what, at] of [['The heading', 'main h2:text-is("The thread")'], ['The bold word', 'main strong:text-is("Silk")'], ['The list', 'main ul > li:text-is("a clasp")']]) if (!(await page.locator(at).count())) fail(`The article: ${what.toLowerCase()} has become ordinary text`)
        await page.locator('main a', { hasText: 'strung' }).first().click({ timeout: 5000 }).catch(() => {})
        if (!(await page.waitForURL(/\/shop\/writing-test-ring$/, { timeout: 15000 }).then(() => page.locator('h1', { hasText: 'Test ring' }).waitFor()).then(() => true, () => false))) fail('The article: the link in the text does not lead to the piece')
      })
      const took: number[] = []
      /** The handbook promises that the page follows within seconds. */
      const follows = async (what: string, test: (html: string) => boolean) => { const t = Date.now(); if (await until(async () => test(await html(site)), 15000, 200)) took.push(Date.now() - t); else fail(`The article: ${what}, and fifteen seconds later its page still does not show that`) }
      await step('change a word, and publish', async () => { await press(page.getByRole('button', { name: 'Article', exact: true })); await unfold(0, text); await word('strong'); await type('light'); await text.getByText('is light and soft').waitFor(); await publishes(); await follows('a word was changed', (h) => h.includes('is light and soft') && !h.includes('is strong and soft')) })
      await step('exchange a picture in the text, and publish', async () => {
        const second = text.locator('.LexicalEditorTheme__upload').nth(1); await drawn(); await middle(second); await second.hover()
        if (!(await until(() => second.locator('.LexicalEditorTheme__upload__overlay').evaluate((e) => getComputedStyle(e).opacity === '1'), 5000, 50))) throw new Error('The buttons over the picture do not come.')
        await take(second.locator('.LexicalEditorTheme__upload__swap-drawer-toggler'), 'library-11'); await publishes(); await follows('a picture in its text was exchanged', (h) => h.includes('Library picture 11') && !h.includes('Library picture 3"'))
      })
      await step('take a picture out of the gallery, and publish', async () => { await unfold(1, gallery); await press(gallery.locator('.array-actions__button').nth(1)); await press(page.locator('.array-actions__remove').filter({ visible: true }).first()); await publishes(); await follows('a picture was taken out of its gallery', (h) => !h.includes('Library picture 10')) })
      await step('let two sections change places, and publish', async () => { await press(page.locator('#field-layout').getByRole('button', { name: /collapse all/i }).first()); await move(page.locator('[id^="layout-row-"]'), 'Film', 1); await publishes(); await follows('two sections changed places', (h) => h.indexOf(called) < h.indexOf('Library picture 5')) })
      await step('hide a section, and publish', async () => { const hide = page.locator('#field-layout__2__hidden'), inIt = page.locator('#layout-row-2 .collapsible__toggle'); await press(inIt.first()); await press(inIt.last()); await press(hide); await publishes(); await follows('a section was hidden', (h) => !h.includes('Library picture 5')) })
      await step('go back to the version that was published first', async () => {
        await goes(page.locator('.doc-tab', { hasText: 'Versions' }), /\/versions/); await page.locator('table').first().waitFor()
        const first = (await ask<{ docs: { id: string; version: { _status: string } }[] }>(`/api/journal/versions?where[parent][equals]=${id}&sort=createdAt&limit=100&depth=0`)).docs.find((v) => v.version._status === 'published')
        const old = page.locator(`a[href$="/versions/${first?.id}"]`).first(); if (!(await old.isVisible())) await press(page.locator('.clickable-arrow--right').first()); await goes(old, /\/versions\/./); await opens(page.locator('.restore-version').getByRole('button', { name: /restore this version/i }))
        const said = await hears(() => press(inside(/confirm/i)), /restored/i)
        if (!/restored successfully/i.test(said)) throw new Error(`The admin says: ${said}`)
        await follows('its first version was restored', (h) => !wrongIn(h, ['is strong and soft', 'Library picture 3"', 'Library picture 5', 'Library picture 10']))
      })
      await step('take the article down', async () => { await page.goto(address); await takeDown(page, press, opens, inside, hears); if (!(await until(async () => (await status(site)) === 404, 15000, 200))) fail('The article: it was taken down, and fifteen seconds later it is still on the site') })
      if (took.length) note(`The page of the article followed each of its ${took.length} changes, the slowest after ${(Math.max(...took) / 1000).toFixed(1)} s.`)
    }
    const takeDown = async (page: Page, press: Hands['press'], opens: Hands['opens'], inside: Hands['inside'], hears: Hands['hears']) => {
      await press(page.locator('.doc-controls__popup .popup-button').first()); await opens(page.locator('#action-unpublish'))
      const said = await hears(() => press(inside(/confirm/i)), /unpublished/i)
      if (!/unpublished successfully/i.test(said)) throw new Error(`The admin says: ${said}`)
    }

    const story = async ({ page, windows, top, step, press, goes, write, day, pick, choose, opens, closes, inside, row, take, takeTicked, type, key, hears, hush, publish, publishes, move, middle, stays, section, allTheSame }: Hands) => {
      const tab = (name: string) => press(page.getByRole('button', { name, exact: true }).first()), gallery = page.locator('#field-gallery'), names = async () => (await gallery.locator('.kd-row').allInnerTexts()).join()
      await step('begin a story', async () => {
        await press(page.locator('.app-header__mobile-nav-toggler, .nav-toggler').filter({ visible: true }).first()); await goes(page.locator('#nav-bridal-stories'), /\/bridal-stories/)
        await goes(page.getByRole('link', { name: /create new/i }).first(), /\/bridal-stories\/\d+/); await write(page.locator('#field-title'), 'A wedding by the river')
      })
      const id = Number(/(\d+)$/.exec(new URL(page.url()).pathname)?.[1]), stored = () => ask(`/api/bridal-stories/${id}?draft=true&depth=0`), site = async () => `/brides/${(await stored()).slug}`
      await step('publish it before the bride has agreed', async () => {
        const said = await publish()
        if (!/consent/i.test(said) || (await stored())._status === 'published' || (await status(await site())) !== 404) fail(`The story: without the consent of the bride it has to be refused, with the reason. The admin says: ${said}`)
      })
      await step('tick the consent and attach the paper', async () => {
        await press(page.locator('#field-consent__confirmed')); await opens(page.locator('#field-consent__document .upload__createNewToggler')); await choose(inside('Choose from this device'), [await file('consent.jpg', await photograph(2))])
        await write(top().locator('#field-title'), 'Consent of a test'); await pick(top().locator('#field-kind'), 'Consent'); await closes(top().locator('#action-save')); await hush()
      })
      // Nobody waits until the admin has saved what was typed first. On a slow line its answer takes a while, and meanwhile the next
      // words are typed. Whoever turns to another app in between, to look up the day, sets off a second save beside the first.
      const meanwhile = async (first: () => Promise<unknown>, next: () => Promise<unknown>, want: string) => {
        let go = () => {}, saves = 0, moved = Date.now()
        const held = new Promise<void>((r) => { go = r }), moves = () => { moved = Date.now() }
        const slow = async (r: Route) => { saves++; const answer = await r.fetch().catch(() => null); await held; await (answer ? r.fulfill({ response: answer }) : r.abort()).catch(() => {}) }
        page.on('request', moves).on('requestfinished', moves); await until(async () => Date.now() - moved > 1000, 15000, 50); page.off('request', moves).off('requestfinished', moves)
        await page.route(/autosave=true/, slow); await first()
        await page.evaluate(() => { for (const value of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { value, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) } })
        if (!(await until(async () => saves > 0, 15000, 50))) throw new Error('The admin does not save by itself.')
        await until(async () => saves > 1, 3000, 50); await next(); go()
        const kept = async () => { const { brideName, weddingDate, location, venue } = await stored(); return [brideName, String(weddingDate).slice(0, 10), location, venue].filter(Boolean).join(', ') }
        if (!(await until(async () => (await kept()) === want, 15000, 200))) fail(`The story: “${want}” was typed one after the other while the admin was saving by itself. Of this it has kept: ${await kept()}. On the screen stand: ${await page.evaluate(() => ['brideName', 'weddingDate input', 'location', 'venue'].map((box) => document.querySelector<HTMLInputElement>('#field-' + box)?.value).join(', '))}`)
        await page.unroute(/autosave=true/, slow)
      }
      await step('fill in two more boxes on a slow line, while the first is still being saved', () => meanwhile(() => write(page.locator('#field-brideName'), 'Test Bride'), async () => { await day(page.locator('#field-weddingDate input'), '12/01/2026'); await write(page.locator('#field-location'), 'Aluva') }, 'Test Bride, 2026-01-12, Aluva'))
      await step('type a name on a slow line, and its second word while the first is still being saved', () => meanwhile(() => write(page.locator('#field-venue'), 'Test'), () => type(' hall'), 'Test Bride, 2026-01-12, Aluva, Test hall'))
      await step('choose the hero, and write words with a picture in them', async () => {
        await take(page.locator('#field-hero .upload__listToggler'), 'library-02')
        const text = (await section('Text')).locator('.ContentEditable__root'), list = page.locator('.slash-menu-popup'), entry = list.getByText('Picture or film')
        await write(text, 'She wore the necklace of her mother.')
        // The bar over words that are chosen: the whole of it is in sight, and the link is the last thing in it.
        await middle(text); await key('Control+Shift+ArrowLeft', 'Control+Shift+ArrowLeft'); const bar = page.locator('.inline-toolbar-popup'); await bar.waitFor()
        const where = () => bar.evaluate((e) => [e, ...e.querySelectorAll('button')].every((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= screen.width && r.top >= 0 && r.bottom <= innerHeight }))
        if (!(await until(where, 5000, 50))) fail('The story on the telephone: the bar over chosen words, with the button for a link, is partly outside the screen')
        await opens(bar.locator('[data-button-key="link"]')); await press(top().locator('label', { hasText: 'A page of this site' }).first()); await press(top().locator('#field-doc .rs__control')); await type('Test ring'); await press(page.locator('.rs__option', { hasText: 'Test ring' }).first()); await closes(inside(/save/i))
        await text.locator('a', { hasText: 'mother' }).waitFor(); await press(text); await key('Control+End', 'Enter')
        // The keyboard of a real telephone lies over the page, and the window keeps its height: there is only less of it to be seen. The line that is being written stands just above the keyboard.
        await page.setViewportSize(phone.viewport); await text.evaluate((e) => { Object.defineProperty(visualViewport, 'height', { get: () => 480, configurable: true }); scrollBy({ top: e.getBoundingClientRect().bottom - 440, behavior: 'instant' }) })
        await type('/'); await entry.waitFor()
        const stand = async () => Promise.all([list, entry].map(async (e) => { const b = (await e.boundingBox())!; return [Math.round(b.y), Math.round(b.y + b.height)] }))
        if (!(await until(async () => { const [[top, end], [from, to]] = await stand(); return top >= 0 && end <= 480 && from >= top && to <= end }, 3000, 50))) fail(`The story on the telephone: the keyboard begins at 480 px, and the list behind “/” stands from ${(await stand()).map((w) => w.join(' to ')).join(' px, with “Picture or film” from ')} px`)
        await page.evaluate(() => { delete (visualViewport as { height?: number }).height }); await opens(entry)
        // Nobody knows the name of a file. A photograph is looked for by what is written about it.
        await write(top().locator('#search-filter-input'), 'Caption of picture 12'); if (!(await until(async () => (await row('library-').count()) === 1, 15000, 50))) throw new Error(`The library was searched for a caption that one picture has, and shows ${await row('library-').count()}.`)
        await closes(row('library-12').locator('button, a').first()); await text.locator('.LexicalEditorTheme__upload').waitFor()
      })
      await step('fill the gallery with eight pictures in one go, and give one another place', async () => {
        await tab('Photographs and film'); await opens(gallery.getByRole('button', { name: 'Choose several from the library' }))
        for (const n of ['06', '04', '05', '07', '08', '09', '10', '11']) await press(row(`library-${n}`).locator('input[type="checkbox"]'))
        await takeTicked(8); if (!(await until(async () => (await names()) === [6, 4, 5, 7, 8, 9, 10, 11].map((n) => `Library picture ${n}`).join(), 10000, 100))) throw new Error(`In the gallery stand: ${await names()}.`)
        await move(page.locator('[id^="gallery-row-"]'), 'Library picture 11', 4)
      })
      await step('add three photographs from the telephone', async () => {
        await opens(gallery.getByRole('button', { name: 'Upload several' }))
        await choose(inside('Choose from this device'), await Promise.all([1, 2, 3].map(async (n) => file(`IMG_300${n}.jpg`, await photograph(n + 2, n < 3 ? 1200 : 1600, n < 3 ? 1600 : 1200))))); await top().locator('#field-alt').waitFor(); await allTheSame()
        for (let n = 1; n <= 3; n++) { if (n > 1) { await press(inside('Next')); await until(async () => (await top().locator('#field-alt').inputValue().catch(() => 'x')) === '', 5000, 50) } await write(top().locator('#field-alt'), `From the telephone ${n}`) }
      })
      await step('go back by mistake, and stay', async () => {
        void page.evaluate(() => { history.back() }).catch(() => {})
        await stays('The way back')
      })
      await step('save them into the gallery', async () => {
        const n = await windows.count(), said = await hears(() => press(inside(/^save/i)), /saved/i)
        if (!said.includes('Successfully saved 3 files')) throw new Error(`The admin says: ${said}`)
        await until(async () => (await windows.count()) < n, 10000, 50); if (!(await until(async () => (await names()).endsWith([1, 2, 3].map((n) => `From the telephone ${n}`).join()), 10000, 100))) throw new Error(`In the gallery stand: ${await names()}.`)
        const { docs } = await ask<{ docs: Entry[] }>('/api/media?depth=0&where[filename][like]=IMG_30')
        if (docs.length !== 3 || !docs.every((d) => d.readyToPublish && d.source === 'The house')) fail(`The story: three photographs were sent from the telephone. Stored: ${JSON.stringify(docs.map((d) => [d.alt, d.source, d.readyToPublish]))}`)
      })
      await step('add a film and a credit, and publish', async () => {
        await take(page.locator('#field-films').getByRole('button', { name: 'Choose several from the library' }), 'library-film')
        await tab('The pieces'); await press(page.locator('#field-credits .array-field__add-row')); await write(page.locator('#field-credits__0__role'), 'Pictures taken by'); await write(page.locator('#field-credits__0__name'), 'Test Studio'); await publishes()
      })
      await read('The story', await site(), [['A wedding by the river', 'Test Bride', 'Test hall, Aluva', 'January 2026', ...picture(2), 'She wore the necklace of her mother.', ...picture(12)], [6, 4, 5, 7, 11, 8, 9, 10].flatMap((n) => picture(n)).concat([1, 2, 3].map((n) => `[From the telephone ${n}]`)), '[film A film from the library]', ['Pictures taken by', 'Test Studio']], async (page, data) => {
        if (!data.some((d) => d['@type'] === 'VideoObject')) fail('The story: search engines are not told of its film')
        if (!(await page.locator('main a[href$="/shop/writing-test-ring"]', { hasText: 'mother' }).count())) fail('The story: the link in its text does not lead to the piece')
      })
      await step('add a word, and publish', async () => { await tab('The story'); await write(page.locator('#field-location'), ' in Kerala'); await publishes(); if (!(await until(async () => (await html(await site())).includes('Aluva in Kerala'), 15000, 200))) fail('The story: a word was added, and fifteen seconds later its page still does not show it') })
      await step('take the story down', async () => { await takeDown(page, press, opens, inside, hears); if (!(await until(async () => (await status(await site())) === 404, 15000, 200))) fail('The story: it was taken down, and fifteen seconds later it is still on the site') })
    }

    // What the journeys are not about: twelve pictures and a film that are in the library already, an author, a piece on the site and a question.
    const LISTS = ['bridal-stories', 'journal', 'pieces', 'faqs', 'authors', 'documents', 'media'], all = async (list: string) => (await ask<{ docs: Entry[] }>(`/api/${list}?limit=0&depth=0&draft=true&sort=-id`)).docs.map((d) => d.id)
    const before = await Promise.all(LISTS.map(all)), library: number[] = []
    for (let n = 1; n <= 12; n++) library.push(await send('/api/media', { name: `library-${String(n).padStart(2, '0')}.jpg`, type: 'image/jpeg', bytes: await photograph(n, n % 3 ? 1600 : 1200, n % 3 ? 1200 : 1600) }, { alt: `Library picture ${n}`, caption: `Caption of picture ${n}`, provenance: 'original', source: 'Test', takenOn: '2026-01-01' }))
    await send('/api/media', { name: 'library-film.webm', type: 'video/webm', bytes: fs.readFileSync('scripts/verify/film.webm') }, { alt: 'A film from the library', poster: library[0], provenance: 'original', source: 'Test', takenOn: '2026-01-01' })
    await post('/api/authors', { name: 'Test Author', credentials: 'Writes for the check' })
    await post('/api/pieces', { name: 'Test ring', slug: 'writing-test-ring', images: [{ image: library[0] }], _status: 'published' })
    await post('/api/faqs', { question: 'Is this a test question?', answer: 'Yes, it is one.', _status: 'published' })

    const desk = { viewport: { width: 1280, height: 900 } }, phone = { ...devices['Pixel 7'], deviceScaleFactor: 1 }
    await Promise.all(([['The photographs at the desk', desk, photographs], ['The article', desk, article], ['The story on the telephone', phone, story]] as const).map(async ([what, screen, writes]) => {
      try { const hands = await somebody(what, screen); try { await writes(hands) } finally { if (hands.low.size) fail(`${what}: too small for a finger, which needs 44 px: ${[...hands.low].map(([name, high]) => `“${name}” ${high} px`).join(', ')}`); await hands.ctx.close() } } catch (e) { fail((e as Error).message) }
      // The article waits for the film that is sent at the same time. Where that failed, it takes the one of the library.
      if (writes === photographs) filmIs('A film from the library')
    }))
    // The newest goes first: a film before the still that it names.
    for (const [i, list] of LISTS.entries()) for (const id of await all(list)) if (!before[i].includes(id)) await fetch(`${base}/api/${list}/${id}`, { method: 'DELETE', headers: auth })
    const stay = (await Promise.all(LISTS.map(all))).flatMap((ids, i) => ids.filter((id) => !before[i].includes(id)).map((id) => `${LISTS[i]} ${id}`))
    if (stay.length) fail(`After the check these could not be taken away again: ${stay.join(', ')}`)
    fs.rmSync(tmp, { recursive: true, force: true })
    note('At a desk: twelve photographs and a film sent at once and one by one, an article with everything an article can hold, left and opened again, published, read at 390 and 1440 px, changed five times, restored and taken down. By finger on a telephone: a bridal story from the refusal without a consent to the last credit, read and taken down as well.')
  })
}
