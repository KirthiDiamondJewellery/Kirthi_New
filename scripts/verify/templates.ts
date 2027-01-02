import fs from 'node:fs'
import type { Browser, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import sharp from 'sharp'
import { indiaDate } from '../../src/lib/india'
import { opensAtOnce, weighsAhead, whereItWasLeft } from './ahead'
import { check, openChromium, until } from './lib'
import { filled } from './filled'
import { byHand, viewerByFingers, viewerByKeys, viewerWhole } from './keys'
import { buyingPages } from './buying'
import { asLargeAsShown, barriers, beneathBar, beneathHead, besidePictures, bigLetters, bothEnds, keptTogether, linesToPress, lowWindow, movedWhole, oneFace, oneMainButton, onOneLevel, onPaper, roomForWords, seenWhole, standsOut, staysPut, stopsInSight, toldClosely, wholeWords, widthSettings, yearsWhole } from './look'
import { difference, whole } from './pictures'
import { namedButGone, reading, tooSmall } from './reading'
import { lighthouseBudgets, WIDTHS } from './site'
import { templatesInWebKit, type ByTap } from './webkit'

const BASELINES = 'tests/visual'

/** Where a visitor stands and where a link there leads, one for every kind of page (ahead.ts). Nobody has opened “List piece 20” before. */
const PIECE = [['/shop', '/shop/template-full']] as const
const LISTED = [['/shop', '/shop/list-piece-20'], ['/shop', '/shop/page/2'], ['/shop', '/shop/collections/template-collection'], ['/journal', '/journal/template-article'], ['/journal', '/journal/page/2'], ['/contact', '/template-kochi']] as const
const CLIENTS = [['/brides', '/brides/template-story'], ['/bespoke', '/bespoke/template-commission']] as const
/** Pages that are left far down, and the link by which. A piece and an article have a link to their list, so the browser holds that again at once. The piece has none to the article that names it: that one has to be fetched on the way back. */
const LEFT = [['/shop', '/shop/list-piece-5'], ['/journal', '/journal/list-article-3'], ['/journal/template-article', '/shop/list-piece-3']] as const

/** A large, detailed test photograph. It is softer than a real one, so on the page it is lighter: real pages will be somewhat slower than measured. */
async function testPhoto(hue: number, w = 2400, h = 3000) {
  const noise = await sharp({ create: { width: w, height: h, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 28 } } }).blur(1.2).png().toBuffer()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><radialGradient id="g" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="hsl(${hue},25%,78%)"/><stop offset="1" stop-color="hsl(${hue},30%,16%)"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w / 2}" cy="${h * 0.42}" r="${w * 0.2}" fill="none" stroke="#f4f1e8" stroke-width="26"/><path d="M${w * 0.4} ${h * 0.56} L${w / 2} ${h * 0.7} L${w * 0.6} ${h * 0.56} Z" fill="#fff" opacity="0.9"/></svg>`
  return sharp(noise).composite([{ input: Buffer.from(svg), blend: 'overlay' }, { input: Buffer.from(svg), blend: 'soft-light' }]).jpeg({ quality: 90 }).toBuffer()
}

/** Pictures below the fold load lazily. Walk the page so every one is asked for, wait until each has arrived, and return to the top:
 *  a screenshot then shows the same thing on every run, not whichever pictures happened to be in time.
 *  Returns the pictures on show that never came. */
export async function settle(page: Page, patience = 20000): Promise<string[]> {
  // No named function in here: the runner would wrap it in a helper that does not exist in the page.
  const missing = await page.evaluate(async (patience) => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) }
    // What lies far to the side is asked for only when somebody swipes there.
    for (const row of document.querySelectorAll('.strip, .gallery-track')) if (row.scrollWidth > row.clientWidth + 1) {
      row.scrollIntoView({ block: 'center', behavior: 'instant' })
      for (let x = row.scrollWidth; x > 0; x -= innerWidth) { row.scrollTo({ left: x, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)) }
      row.scrollTo({ left: 0, behavior: 'instant' })
    }
    // A picture inside a closed menu is never asked for, so only those on show are waited for, and none for ever.
    const shown = [...document.images].filter((i) => i.getClientRects().length)
    await Promise.all(shown.map((i) => Promise.race([i.complete ? null : new Promise((r) => { i.onload = i.onerror = r }), new Promise((r) => setTimeout(r, patience))])))
    // Arrived is not yet drawn: until a picture is decoded the page shows its blurred stand-in.
    await Promise.all(shown.map((i) => { i.decoding = 'sync'; return Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 10000))]) }))
    scrollTo(0, 0)
    return shown.filter((i) => !i.complete || !i.naturalWidth).map((i) => i.currentSrc || i.src)
  }, patience)
  await page.waitForTimeout(250)
  return missing
}

/** One page of every kind has its picture, on a phone and on a wide screen: a change nobody meant shows there first. The stories, the commissions, the pieces and the buying have theirs beside their own checks. */
const PICTURED = ['/shop', '/shop/kinds/rings', '/shop/collections/template-collection', '/journal', '/journal/template-article', '/template-kochi', '/template-heritage', '/contact', '/pages/template-policy']

/** The button in the Boutique: the sheet comes, says which list is open, closes by its grip, under a finger and with Escape, and leads to a kind. Before the script has come the same links stand in the page. */
async function chooseAKind(browser: Browser, base: string, fail: (m: string) => void) {
  const open = '[data-open="kinds"]', isOpen = (page: Page) => page.evaluate(() => (document.getElementById('kinds') as HTMLDialogElement | null)?.open ?? false)
  for (const width of [360, 1440]) {
    const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage(), say = (m: string) => fail(`The kinds of pieces at ${width} px: ${m}`)
    await page.goto(base + '/shop/kinds/rings', { waitUntil: 'networkidle' })
    const show = async () => { await page.locator(open).click(); await page.waitForTimeout(600); return isOpen(page) }
    if (!(await show())) { say('the button opens nothing'); continue }
    const lines = await page.locator('#kinds a').evaluateAll((all) => all.map((a) => ({ words: a.textContent, high: a.getBoundingClientRect().height, here: a.getAttribute('aria-current') })))
    if (lines.length < 5) say(`the sheet has only ${lines.length} lines`)
    for (const l of lines) if (l.high < 48) say(`“${l.words}” is ${l.high} px high`)
    if (lines.filter((l) => l.here).map((l) => l.words?.split(' ')[0]).join() !== 'Rings') say('the open list is not marked')
    for (const m of await barriers(page)) say(m)
    await page.locator('#kinds .sheet-grip').click(); await page.waitForTimeout(600)
    if (await isOpen(page)) say('what closes the sheet does not')
    await show(); await page.keyboard.press('Escape'); await page.waitForTimeout(600)
    if (await isOpen(page)) say('Escape does not close the sheet')
    if (!(await page.evaluate((open) => document.activeElement?.matches(open), open))) say('afterwards the keyboard is not back at the button')
    if (width < 900) {
      await show()
      const grip = (await page.locator('#kinds .sheet-grip').boundingBox())!
      await page.mouse.move(grip.x + grip.width / 2, grip.y + 12); await page.mouse.down(); await page.mouse.move(grip.x + grip.width / 2, grip.y + 400, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(600)
      if (await isOpen(page)) say('the sheet does not follow the finger down')
    }
    await show(); await page.locator('#kinds a[href="/shop/kinds/earrings"]').click()
    await page.waitForURL(/\/shop\/kinds\/earrings$/, { timeout: 8000 }).catch(() => say('a line leads nowhere'))
    await page.waitForTimeout(400)
    if (await isOpen(page)) say('the sheet stays open over the page that was chosen')
    await page.context().close()
    const plain = await (await browser.newContext({ viewport: { width, height: 800 }, javaScriptEnabled: false })).newPage()
    await plain.goto(base + '/shop'); await plain.locator(open).click()
    if (!(await plain.locator('#kinds a[href="/shop/kinds/rings"]').isVisible())) say('without JavaScript the links do not stand in the page')
    else { await plain.locator('#kinds a[href="/shop/kinds/rings"]').click(); if (!plain.url().endsWith('/shop/kinds/rings')) say('without JavaScript a line leads nowhere') }
    await plain.context().close()
  }
}

/** Compares a screenshot with its stored baseline. Only UPDATE_BASELINES writes one: a picture that is missing would otherwise be taken from whatever the page looks like today. */
function compare(name: string, shot: Buffer, fail: (m: string) => void, note: (m: string) => void) {
  const file = `${BASELINES}/${name}.png`
  const keep = (what: string, data: Buffer) => { fs.mkdirSync('verify-report/screens', { recursive: true }); fs.writeFileSync(`verify-report/screens/${name}.${what}.png`, data) }
  if (process.env.UPDATE_BASELINES) {
    fs.mkdirSync(BASELINES, { recursive: true })
    fs.writeFileSync(file, shot)
    return note(`Baseline kept: ${file}`)
  }
  if (!fs.existsSync(file)) { keep('now', shot); return fail(`${name}: there is no baseline in ${BASELINES}. Look at verify-report/screens/${name}.now.png and, if it is right, copy it to ${file}.`) }
  const a = PNG.sync.read(fs.readFileSync(file)), b = PNG.sync.read(shot)
  if (a.width !== b.width || a.height !== b.height) { keep('now', shot); return fail(`${name}: size changed from ${a.width}×${a.height} to ${b.width}×${b.height}`) }
  const d = difference(a, b)
  if (d.same) return
  keep('now', shot); keep('diff', PNG.sync.write(d.diff))
  fail(`${name} is not as its baseline: ${d.why} (see verify-report/screens)`)
}

async function shared(page: Page, path: string, width: number, fail: (m: string) => void) {
  const { cut } = await reading(page), small = await tooSmall(page)
  if (cut.length) fail(`${path} @${width}: words are cut off: ${cut.slice(0, 3).join('; ')}`)
  if (width === 390) for (const gone of await namedButGone(new URL(page.url()).origin, await page.content())) fail(`${path} names a picture or a film that is not there: ${gone}`)
  const info = await page.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    junk: (document.querySelector('main') as HTMLElement).innerText.match(/\bundefined\b|\bnull\b|\[object Object\]|NaN/)?.[0] ?? null,
    emptyHeads: [...document.querySelectorAll('main h1, main h2, main h3')].filter((h) => !(h.textContent ?? '').trim()).length,
    emptySections: [...document.querySelectorAll('main section')].filter((s) => (s as HTMLElement).innerText.trim().length === 0 && !s.querySelector('img, video')).length,
    // The title of a page and an opening may stand alone. Any other heading has something to announce, if only what a press on it opens.
    lonely: [...document.querySelectorAll('main section:not(.page-head, .hero, [data-block="hero"])')].flatMap((s) => {
      const said = (s as HTMLElement).innerText.trim(), heads = [...s.querySelectorAll('h2, h3')].map((h) => (h as HTMLElement).innerText.trim()).join('')
      return said && said.replace(/\s/g, '') === heads.replace(/\s/g, '') && !s.querySelector('img, video, iframe, a, button, input, summary') ? [said.slice(0, 40)] : []
    }),
    // A section ends where the last of its parts ends. A strip of nothing after it looks like a larger distance to the next one.
    strips: [...document.querySelectorAll('main section:not(.page-head, .hero)')].flatMap((s) => {
      const inner = s.getBoundingClientRect().bottom - parseFloat(getComputedStyle(s).paddingBottom), last = Math.max(...[...s.children].filter((e) => e.getClientRects().length && getComputedStyle(e).position !== 'absolute').map((e) => e.getBoundingClientRect().bottom + parseFloat(getComputedStyle(e).marginBottom)))
      return Number.isFinite(last) && inner - last > 2 ? [`${s.getAttribute('data-block') ?? (s.className || 'a section')} (${Math.round(inner - last)} px)`] : []
    }),
  }))
  if (info.strips.length) fail(`${path} @${width}: nothing stands at the end of ${info.strips.slice(0, 4).join(', ')}`)
  // Lists are read in rows: the second piece stands beside the first, and whatever stands to the right of an entry begins at its height, with a picture or without.
  const rows = await page.evaluate(() => [...document.querySelectorAll('.tiles, .strip, .stories')].flatMap((list) => {
    const at = [...list.children].map((e) => e.getBoundingClientRect()), name = `.${list.className.split(' ').join('.')}`
    const uneven = at.filter((b, i) => i && b.left > at[i - 1].left + 1 && Math.abs(b.top - at[i - 1].top) > 1).length
    return [uneven ? `${name} has ${uneven} entries that do not begin at the height of the one before` : '', at.length > 1 && list.matches('.tiles') && at[1].left <= at[0].left ? `the second of ${name} does not stand beside the first` : '', at.some((r) => r.width < 150) ? `${name} is squeezed to ${Math.round(Math.min(...at.map((r) => r.width)))} px` : ''].filter(Boolean)
  }))
  for (const r of rows) fail(`${path} @${width}: ${r}`)
  // However narrow its column, a number is never broken in two. A long row of numbers breaks between them.
  const broken = await page.evaluate(() => {
    const found: string[] = [], texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), r = document.createRange()
    while (texts.nextNode()) {
      const node = texts.currentNode
      if (!node.parentElement?.closest('script, style')) for (const m of (node.textContent ?? '').matchAll(/\d[\d.,]*\d/g)) { r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); if (new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size > 1) found.push(m[0]) }
    }
    return found
  })
  if (broken.length) fail(`${path} @${width}: broken in two: ${broken.slice(0, 4).join(', ')}`)
  if (info.h1 !== 1) fail(`${path} @${width}: ${info.h1} h1 elements`)
  if (width < 1024 && small.length) fail(`${path} @${width}: touch targets under 44px: ${small.slice(0, 4).join(', ')}`)
  if (info.junk) fail(`${path} @${width}: the page prints “${info.junk}”`)
  if (info.emptyHeads) fail(`${path} @${width}: ${info.emptyHeads} empty heading(s)`)
  if (info.emptySections) fail(`${path} @${width}: ${info.emptySections} empty section(s) left on the page`)
  if (info.lonely.length) fail(`${path} @${width}: nothing stands beneath the heading “${info.lonely.slice(0, 3).join('”, “')}”`)
}

/** A text of these paragraphs with a photograph and a quotation beneath them. */
const pictured = (media: number, ...paras: string[]) => { const text = rich(...paras); text.root.children.push({ type: 'upload', version: 3, format: '', id: '66f0a1b2c3d4e5f6a7b8c9d0', relationTo: 'media', value: media, fields: null } as never, { ...rich('A quotation.').root.children[0], type: 'quote' }); return text }
export const rich = (...paras: string[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: paras.map((text) => ({ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] })) } })
/** The words of a page as a reader sees them, in order: without those that wait, hidden, for their moment. */
const words = (html: string) => html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<div[^>]*\shidden=""[\s\S]*?<\/div>/g, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').toLowerCase()

/** Signs in, and gives what a check needs to fill the throwaway database. */
export async function workbench(base: string, admin: { email: string; password: string }) {
  const login = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json()) as { token?: string }
  const auth = { authorization: `JWT ${login.token}` }
  const post = async (path: string, data: unknown) => (await (await fetch(base + path, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) })).json()) as { doc?: { id: number }; errors?: unknown }
  const send = async (path: string, file: { name: string; type: string; bytes: Buffer }, data: Record<string, unknown>) => {
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.name)
    form.append('_payload', JSON.stringify(data))
    const r = (await (await fetch(base + path, { method: 'POST', headers: auth, body: form })).json()) as { doc?: { id: number } }
    if (!r.doc) throw new Error('Test upload failed: ' + JSON.stringify(r).slice(0, 300))
    return r.doc.id
  }
  const upload = async (name: string, hue: number, data: Record<string, unknown>, w?: number, h?: number) =>
    send('/api/media', { name, type: 'image/jpeg', bytes: await testPhoto(hue, w, h) }, { provenance: 'original', source: 'Verification run', takenOn: '2026-01-01', ...data })
  return { auth, post, send, upload }
}

/**
 * Checks each real page template against content made only for this run, in the throwaway database:
 * one entry with everything filled in, one with only what is required, and for the piece one with hostile lengths.
 */
export async function templateChecks(base: string, admin: { email: string; password: string }, env: Record<string, string>) {
  const { auth, post, upload } = await workbench(base, admin)
  const made: [string, number][] = []

  await check('template-piece', 'Piece page: full, minimal and stress entries at every width', async ({ fail, note, stopped }) => {
    const hero = await upload('piece-hero.jpg', 205, { alt: 'A diamond ring, seen from above' })
    const worn = await upload('piece-worn.jpg', 28, { alt: 'The ring on a hand', caption: 'Shown for scale' })
    const sketch = await upload('piece-sketch.jpg', 60, { alt: 'The pencil sketch for the ring' })
    const shop = await post('/api/boutiques', { name: 'Kept at 7713 boutique', slug: 'template-kept-at', streetAddress: '1 Test Road', locality: 'Calicut', phone: '+91 98470 86003', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'draft' })
    const minimal = await post('/api/pieces', { name: 'Minimal piece', slug: 'template-minimal', _status: 'published' })
    // A visitor gets the photograph and never the record about it, which holds names and rights.
    const media = (await (await fetch(base + `/api/media/${hero}`, { headers: auth })).json()) as { url?: string }
    if (!media.url || !(await fetch(new URL(media.url, base))).ok) fail('A complete photograph does not load for a visitor')
    if ((await fetch(base + `/api/media/${hero}`)).ok) fail('A visitor can read the record of a photograph')
    const long = await post('/api/pieces', { name: 'A piece with an exceptionally long descriptive name that a real catalogue would never use but an import might produce', slug: 'template-long', reference: 'REFERENCE-NUMBER-OF-UNUSUAL-LENGTH-000000000001', shortDescription: 'Supercalifragilisticexpialidocious'.repeat(6), images: [{ image: hero, role: 'hero' }], dimensions: 'From 1,250.5 to 1,420.5 mm', sizes: '6 7 8 9 10 11 12 13 14 15 16 17 18', stones: [{ type: 'Diamond', origin: 'natural', shape: 'Round brilliant with an unusually long shape description', carat: 12.345, count: 144 }], _status: 'published' })
    const full = await post('/api/pieces', {
      name: 'Full piece', slug: 'template-full', reference: 'KD-0001', category: 'Ring', shortDescription: 'A solitaire ring made for one stone.', description: rich('The ring was drawn for the stone it holds.'), designStory: rich('Four claws, cut by hand, hold the stone above a tapered band.'),
      images: [{ image: hero, role: 'hero' }, { image: worn, role: 'on-body' }, { image: sketch, role: 'sketch' }],
      metal: 'Gold', goldWeight: 3.9, goldPurity: '18kt', grossWeight: 4.2, netWeight: 3.9, dimensions: '6.5 mm head', sizes: 'Made to size', isRing: true, ringInside: 16.5, huid: 'AB12CD', liesAt: shop.doc?.id,
      stones: [{ type: 'Diamond', origin: 'natural', shape: 'Round brilliant', carat: 1.01, colour: 'F', clarity: 'VS1', cut: 'Excellent', count: 1, setting: 'Four-claw' }, { type: 'Diamond', origin: 'laboratory-grown', treatment: 'heated', shape: 'Round', carat: 0.12, count: 12, setting: 'Pavé' }],
      certificateLab: 'GIA', certificateNumber: '0000000000', availability: 'made-to-order', leadTime: '2 weeks', care: 'Clean with a soft brush.', sellingMode: 'enquire', price: 350000, priceAgain: 350000, priceNote: 'engraving included',
      relatedPieces: minimal.doc ? [minimal.doc.id] : [], _status: 'published',
    })
    // A piece priced from the gold rate: gold at the day's rate, plus stones and labour, plus GST.
    const day = (ago = 0) => indiaDate(new Date(Date.now() - ago * 86400_000))
    const setRate = (rate22: number, date = day(), keepDays = 3) => fetch(base + '/api/globals/gold-rate', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ rate22, rateDate: `${date}T00:00:00.000Z`, keepDays, automatic: false }) })
    await setRate(11615)
    const priced = await post('/api/pieces', { name: 'Priced piece', slug: 'template-priced', goldWeight: 4.2, goldPurity: '18kt', diamondValue: 250000, labour: 18000, _status: 'published' })
    if (!priced.doc) return fail('Could not create the priced test piece: ' + JSON.stringify(priced).slice(0, 300))
    made.push(['pieces', priced.doc.id])
    for (const [n, d] of [['minimal', minimal], ['long', long], ['full', full]] as const) { if (!d.doc) return fail(`Could not create the ${n} test piece: ${JSON.stringify(d).slice(0, 300)}`); made.push(['pieces', d.doc.id]) }
    for (const id of [hero, worn, sketch]) made.push(['media', id])
    if (!shop.doc) return fail('Could not create the boutique that has the test piece: ' + JSON.stringify(shop).slice(0, 300))
    made.push(['boutiques', shop.doc.id])
    if (!(await until(async () => (await fetch(base + '/shop/template-full')).status === 200, 15000, 500))) return fail('The test piece did not appear')
    // What stays in the house: the number of the hallmark, where the piece lies, and what the second price is for. The page holds none of it, and neither does the data that a click loads.
    for (const [what, headers] of [['page', {}], ['data', { rsc: '1' }]] as [string, Record<string, string>][]) {
      const source = await (await fetch(base + '/shop/template-full', { headers })).text(), told = ['AB12CD', '7713', 'liesAt', 'priceAgain'].filter((word) => source.includes(word))
      if (!source.includes('Hallmarked, with HUID')) fail(`The ${what} of the full piece does not say that it is hallmarked`)
      if (told.length) fail(`The ${what} of the full piece tells what stays in the house: ${told.join(', ')}`)
    }

    {
      const page1 = async () => (await (await fetch(base + '/shop/template-priced')).text()).replace(/<[^>]+>/g, ' ').replace(/&#x27;|&rsquo;/g, "'").replace(/\s+/g, ' ')
      const first = await until(async () => { const x = await page1(); return x.includes('₹3,17,180') ? x : null }, 15000, 500)
      if (!first) fail('A piece of 4.2 g of 18kt gold at Rs 9,510, Rs 2,50,000 of diamonds and Rs 18,000 labour should cost ₹3,17,180 with 3% GST; the page does not show that')
      else {
        for (const want of ['Gold, 4.2 g of 18 carat (750)', '₹39,942', 'Diamonds', '₹2,50,000', 'Labour', '₹18,000', 'GST at 3%', '₹9,238', `Price for ${new Date(day()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`, 'Enquire about this piece']) if (!first.includes(want)) fail(`The priced piece does not show “${want}”`)
        if (/another ID/.test(first)) fail('The priced piece asks for “PAN or another ID”, but above the limit the law wants the PAN')
        if (first.includes('Coloured stones')) fail('The priced piece shows a coloured stones line though it has none')
        const html = await (await fetch(base + '/shop/template-priced')).text()
        if (!/"offers":\{"@type":"Offer","price":317180,"priceCurrency":"INR","availability":"https:\/\/schema.org\/InStoreOnly"/.test(html)) fail('The priced piece does not offer its worked-out price, as sold in the boutiques, in its Product data')
        // Nothing can be paid for on the site yet, so no page may speak of it.
        if (/\bbuy\b|buy online|add to|checkout/i.test(first)) fail('The page of a piece speaks of buying although nothing can be bought on the site')
      }
      // Stones without a value: no price at all is better than one that is too low. A typed 0 is an answer.
      const stones = async (data: object) => {
        const r = await fetch(base + `/api/pieces/${priced.doc!.id}`, { method: 'PATCH', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) })
        if (!r.ok) fail(`The stones of the priced piece could not be changed (${r.status}): ${(await r.text()).slice(0, 200)}`)
      }
      await stones({ stones: [{ type: 'Diamond', origin: 'natural' }], diamondValue: null })
      if (!(await until(async () => { const x = await page1(); return x.includes('Price on request') && !x.includes('₹') }, 15000, 500))) fail('A piece with stones and no value for them still shows a price, which is too low')
      else if (/"offers"/.test(await (await fetch(base + '/shop/template-priced')).text())) fail('A piece with stones and no value for them still offers a price in its Product data')
      await stones({ diamondValue: 0 })
      if (!(await until(async () => (await page1()).includes('₹59,680'), 15000, 500))) fail('A piece whose stones are in the labour charge, with a typed 0, does not show its price of ₹59,680')
      await stones({ stones: [], diamondValue: 250000 })
      // When the gold rate moves, the price follows without anyone touching the piece.
      await setRate(11700)
      if (!(await until(async () => (await page1()).includes('₹3,17,483'), 20000, 500))) fail('After the gold rate moved from 11,615 to 11,700 the price did not move to ₹3,17,483 within 20 seconds')
      else note('Priced piece: ₹3,17,180 at a 22kt rate of 11,615 (18kt 9,510), then ₹3,17,483 within seconds of the rate moving to 11,700.')
      // A slip of the finger neither reprices the house nor takes its prices away.
      for (const [what, slip] of [['of Rs 1,170', await setRate(1170)], ['for nine days ago', await setRate(11700, day(9))]] as const) if (slip.status !== 400) fail(`A gold rate ${what} typed by hand was answered ${slip.status}; it should be refused`)
      // A rate that nobody renewed for days makes no price, neither on the page nor for search engines. It is entered while the house still uses a rate for longer.
      await setRate(11700, day(9), 30)
      await setRate(11700, day(9))
      if (!(await until(async () => { const x = await page1(); return x.includes('Price on request') && !x.includes('₹3,17,483') }, 20000, 500))) fail('A piece priced by a gold rate that is nine days old does not change to “Price on request”')
      else if (/"offers"/.test(await (await fetch(base + '/shop/template-priced')).text())) fail('A piece without a price today still offers one in its Product data')
      else note('Nine days without a new gold rate: the piece shows “Price on request”, and offers no price in its data.')
      await setRate(11700)
    }
    const browser = await openChromium()
    const paths = ['/shop/template-full', '/shop/template-minimal', '/shop/template-long', '/shop/template-priced']
    for (const width of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1024, isMobile: width < 768 })
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('console', (m) => { if (m.type() === 'error' || /hydrat/i.test(m.text())) errors.push(m.text()) })
      page.on('pageerror', (e) => errors.push(String(e)))
      for (const path of paths) {
        errors.length = 0
        await page.goto(base + path, { waitUntil: 'load' })
        await page.waitForTimeout(400)
        await shared(page, path, width, fail)
        if (errors.length) fail(`${path} @${width}: ${errors.slice(0, 2).join(' | ')}`)
      }

      // The full piece: everything that was filled in is shown, and works.
      await page.goto(base + '/shop/template-full', { waitUntil: 'load' })
      const f = await page.evaluate(() => {
        const first = document.querySelector<HTMLImageElement>('.gallery-track img')
        return {
          slides: document.querySelectorAll('.gallery-track > *').length, counter: document.querySelector('.gallery-meta')?.textContent ?? '',
          first: first ? { alt: first.alt, w: first.getAttribute('width'), h: first.getAttribute('height'), eager: first.loading === 'eager', prio: first.getAttribute('fetchpriority'), srcset: first.srcset.split(',').length, shown: first.currentSrc } : null,
          lazy: [...document.querySelectorAll<HTMLImageElement>('main img')].slice(1).every((i) => i.loading === 'lazy'),
          text: (document.querySelector('main') as HTMLElement).innerText.replace(/\u00a0/g, ' '), // which ties a number to its unit
          ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? '').join(''),
        }
      })
      if (f.slides !== 3) fail(`@${width}: the gallery shows ${f.slides} of 3 images`)
      if (!f.first) fail(`@${width}: no hero image`)
      else {
        if (!f.first.alt) fail(`@${width}: the hero image has no alt text`)
        if (!f.first.w || !f.first.h) fail(`@${width}: the hero image has no width and height, so the page can shift as it loads`)
        if (!f.first.eager || f.first.prio !== 'high') fail(`@${width}: the hero image is not loaded with priority`)
        if (f.first.srcset < 3) fail(`@${width}: the hero image is offered at only ${f.first.srcset} width(s)`)
      }
      if (!f.lazy) fail(`@${width}: images below the first are not lazy`)
      for (const want of ['Full piece', 'KD-0001', '₹3,50,000', 'including GST, engraving included', 'The details', '18 carat (750)', 'Hallmarked, with HUID', 'Inner diameter 16.5 mm', 'Round brilliant', '1.01 ct', 'Natural', 'Laboratory-grown, heated', 'Clarity VS1', 'GIA', 'From sketch to piece', 'Related pieces', 'Minimal piece', 'Four claws']) if (!f.text.toLowerCase().includes(want.toLowerCase())) fail(`@${width}: the full piece does not show “${want}”`)
      if (f.text.includes('AB12CD')) fail(`@${width}: the page shows the number of the hallmark, which anybody could copy`)
      if (!/"@type":"Product"/.test(f.ld) || !/"image":\[/.test(f.ld)) fail(`@${width}: Product data is missing or has no image`)
      if (/https?:\/\/[^"]*https?:\/\//.test(f.ld)) fail(`@${width}: structured data carries a doubled address`)
      if (width === 390) {
        const ld = JSON.parse(f.ld.slice(f.ld.indexOf('['), f.ld.indexOf(']}]') + 3).replace(/^\[\{"@context":"https:\/\/schema.org","@type":"Product"/, '[{"@context":"https://schema.org","@type":"Product"')) as { image?: string[] }[]
        const img = ld[0]?.image?.[0]
        if (!img) fail('Product data has no image address'); else { const r = await fetch(img.replace(/^https?:\/\/[^/]+/, base)); if (!r.ok) fail(`The Product image address does not load (${r.status})`); if (/noindex/.test(r.headers.get('x-robots-tag') ?? '')) fail('Product images are marked noindex, so image search cannot keep them') }
        const og = await page.locator('meta[property="og:image"]').getAttribute('content')
        if (!og || og.endsWith('/share.png')) fail('The piece is shared with the generic image instead of its own photograph')
        else {
          // Whoever draws the message asks for no modern format, and WhatsApp takes no more than 600 KB.
          const r = await fetch(og.replace(/^https?:\/\/[^/]+/, base), { headers: { accept: '*/*' } }), bytes = Buffer.from(await r.arrayBuffer()), { format, width } = r.ok ? await sharp(bytes).metadata() : {}
          if (format !== 'jpeg' || width !== 1200 || bytes.length > 600 * 1024) fail(`The piece is shared with a picture of ${Math.round(bytes.length / 1024)} KB, ${width} wide, ${format} (${r.status})`)
          else note(`The piece is shared with its photograph as a JPEG of ${Math.round(bytes.length / 1024)} KB, 1200 wide.`)
        }
      }
      // Its price stands on the page, so it stands in the data as well, as that of a piece which is sold in the boutiques.
      if (!/"offers":\{"@type":"Offer","price":350000,"priceCurrency":"INR","availability":"https:\/\/schema.org\/InStoreOnly"/.test(f.ld)) fail(`@${width}: the Product data of a piece sold by enquiry does not offer its price as sold in the boutiques`)

      if (width === 390 || width === 1440) {
        // A mouse cannot swipe, so there the gallery has two buttons. A finger needs none.
        const next = page.locator('.gallery-meta [data-turn="1"]')
        if ((await next.isVisible()) !== (width === 1440)) fail(`@${width}: the buttons beneath the gallery are ${width === 1440 ? 'missing for a mouse' : 'shown to a finger, which swipes'}`)
        else if (width === 1440) {
          const at = async () => { await page.waitForTimeout(1200); return page.locator('.gallery [data-count]').innerText() }
          await next.click(); if ((await at()) !== '2') fail(`@${width}: “Next” beneath the gallery does not lead to the second picture`)
          // Two quick presses are two pictures, and before the first comes the last. The second press comes while the pictures still move.
          for (const [label, turn, want] of [['Next', '1', '3'], ['Previous', '-1', '2']]) {
            await page.goto(base + '/shop/template-full', { waitUntil: 'load' }); await page.waitForTimeout(400)
            await page.locator(`.gallery-meta [data-turn="${turn}"]`).evaluate(async (b: HTMLElement) => { b.click(); await new Promise((r) => setTimeout(r, 120)); b.click() })
            const is = await at(); if (is !== want) fail(`@${width}: pressed twice from the first picture, “${label}” beneath the gallery leads to picture ${is} instead of ${want}`)
          }
          await page.goto(base + '/shop/template-full', { waitUntil: 'load' })
        }
        // Tap the hero: the viewer opens with the picture, zooms, and closes.
        await page.locator('.gallery-track [data-zoom]').first().click()
        await page.waitForTimeout(500)
        if (!(await page.evaluate(() => (document.getElementById('viewer') as HTMLDialogElement).open))) fail(`@${width}: the image viewer did not open`)
        else { await page.mouse.wheel(0, -500); await page.waitForTimeout(200); if ((await page.locator('.viewer-zoom').innerText()) === '100%') fail(`@${width}: the viewer did not zoom`); await page.keyboard.press('Escape'); await page.waitForTimeout(500) }
        // The compare slider moves.
        const before = await page.locator('.compare').evaluate((c) => getComputedStyle(c).getPropertyValue('--split'))
        await page.locator('.compare input').evaluate((r: HTMLInputElement) => { r.value = '20'; r.dispatchEvent(new Event('input', { bubbles: true })) })
        if ((await page.locator('.compare').evaluate((c) => getComputedStyle(c).getPropertyValue('--split'))) === before) fail(`@${width}: the sketch-to-piece slider does not move`)
        // Enquire: the sheet opens knowing which piece it is about.
        await page.locator('main [data-open="enquire"]').first().click()
        await page.waitForTimeout(600)
        if (!((await page.locator('#enquire [data-context-out]').textContent()) ?? '').includes('Full piece')) fail(`@${width}: the enquiry sheet does not name the piece`)
        await page.keyboard.press('Escape'); await page.waitForTimeout(500)
        await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300)
        for (const src of await settle(page)) fail(`@${width}: a picture on the full piece never came: ${src}`)
        // The keyboard closed the sheet, so the button that opened it wears the ring.
        await page.evaluate(() => (document.activeElement as HTMLElement).blur())
        compare(`piece-full-${width}`, await whole(page), fail, note)
        await viewerByKeys(page, base + '/shop/template-full', (m) => fail(`@${width}: ${m}`))
        if (width === 390) await viewerByFingers(page, base + '/shop/template-full', (m) => fail(`@${width}: ${m}`))
        if (width === 390) await byHand(page, base + '/shop/template-full', 'viewer', 'main [data-zoom]', (m) => fail(`@${width}: ${m}`))
      }

      // The minimal piece: nothing that was left out leaves a trace.
      await page.goto(base + '/shop/template-minimal', { waitUntil: 'load' })
      const m = await page.evaluate(() => ({ text: (document.querySelector('main') as HTMLElement).innerText, imgs: document.querySelectorAll('main article img, main article video').length, gallery: Boolean(document.querySelector('.gallery')), sections: document.querySelectorAll('main article section').length }))
      for (const gone of ['the details', 'certificate', 'from sketch', 'related pieces', 'the design', 'worn by', '₹', 'ref.', 'gst']) if (m.text.toLowerCase().includes(gone)) fail(`@${width}: the minimal piece still shows “${gone}”`)
      if (m.imgs || m.gallery) fail(`@${width}: the minimal piece shows an empty gallery or image`)
      if (m.sections !== 1) fail(`@${width}: the minimal piece has ${m.sections} sections; only its heading block should remain`)
      if (width === 390) compare('piece-minimal-390', await whole(page), fail, note)
      if (width === 390) {
        // The buttons at the foot of a phone step back while the page's own is in sight.
        await page.goto(base + '/shop/template-full', { waitUntil: 'load' })
        for (let y = 0; y < 6000 && !(await page.locator('.dock').isVisible()); y += 300) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await page.waitForTimeout(300) }
        if (await page.locator('.dock').isVisible()) compare('dock-390', await page.locator('.dock').screenshot({ animations: 'disabled' }), fail, note)
        else fail('Nowhere on the full piece do the buttons at the foot of a phone come into sight')
      }
      await ctx.close()
    }

    for (const width of [390, 1440]) {
      const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage()
      for (const path of paths) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        for (const m of await barriers(page)) fail(`${path} @${width}: ${m}`)
      }
    }
    // A phone has two to three points for each of the page's, and asks for a larger copy than a screen of the same width.
    for (const [phone, width, height, deviceScaleFactor, wanted] of [['an iPhone', 390, 844, 3, 1200], ['an Android phone', 412, 915, 2.625, 1200], ['the largest iPhone', 440, 956, 3, 1440]] as const) {
      const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true })).newPage()
      await page.goto(base + '/shop/template-full', { waitUntil: 'load' })
      const shown = await page.locator('.gallery-track img').first().evaluate((i: HTMLImageElement) => i.currentSrc)
      if (!shown.includes(`w=${wanted}&`)) fail(`The hero image on ${phone} is the copy of ${shown.match(/w=(\d+)/)?.[1] ?? 'no width'}, not that of ${wanted}`)
      // The same address answers in AVIF or WebP, whichever the browser says it can read.
      for (const [format, accept] of [['avif', 'image/avif,image/webp,*/*'], ['webp', 'image/webp,*/*']] as const) {
        const r = await fetch(shown, { headers: { accept } }), size = (await r.arrayBuffer()).byteLength / 1024
        if (r.headers.get('content-type') !== `image/${format}`) fail(`The hero image is not served as ${format.toUpperCase()} to a browser that asks for it (got ${r.headers.get('content-type')})`)
        if (size > 200) fail(`The hero image on ${phone} is ${size.toFixed(0)} KB as ${format}, over 200 KB`); else note(`Hero image on ${phone}, ${format.toUpperCase()}: ${size.toFixed(0)} KB.`)
      }
      await page.context().close()
    }
    await viewerWhole(browser, base + '/shop/template-full', fail)
    await besidePictures(await browser.newPage(), base + '/shop/template-long', (m) => fail(`The very long piece: ${m}`))
    const eye = await browser.newPage()
    for (const look of [asLargeAsShown, besidePictures, bigLetters, lowWindow, oneFace, onPaper, standsOut, staysPut]) await look(eye, base + '/shop/template-full', (m) => fail(`The full piece: ${m}`))
    // Without JavaScript the whole piece is still there to read.
    const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage()
    await plain.goto(base + '/shop/template-full')
    const t = await plain.locator('main').innerText()
    for (const want of ['Full piece', 'The details', 'Round brilliant', 'GIA']) if (!t.toLowerCase().includes(want.toLowerCase())) fail(`Without JavaScript the piece page does not show “${want}”`)
    if ((await plain.locator('.gallery-track img').count()) !== 3) fail('Without JavaScript the gallery images are missing')
    const byTap: ByTap = (browser, fail, note) => opensAtOnce(browser, base, PIECE, fail, note)
    await byTap(browser, fail, note)
    await browser.close()
    await templatesInWebKit(base, paths, '/shop/template-full', shared, fail, note, byTap)

    await lighthouseBudgets(base, ['/shop/template-full', '/shop/template-minimal'], { fail, note, stopped })
    note(`Three entries (full, minimal, very long) at ${WIDTHS.join(', ')} px; viewer, compare slider and enquiry sheet at 390 and 1440; axe at 390 and 1440; no-JavaScript read; Lighthouse; visual baselines.`)
  })

  await check('template-pages', 'Lists, collection, article, boutique, page and policy: full and minimal entries, paging, every width', async ({ fail, note, stopped }) => {
    const need = async (what: string, path: string, data: unknown) => { const r = await post(path, data); if (!r.doc) throw new Error(`Could not create ${what}: ${JSON.stringify(r).slice(0, 300)}`); made.push([path.replace('/api/', ''), r.doc.id]); return r.doc.id }
    const photo = await upload('pages-photo.jpg', 190, { alt: 'The front of a boutique', caption: 'The entrance', credit: 'Verification run' })
    const second = await upload('pages-second.jpg', 30, { alt: 'A workbench with tools' })
    made.push(['media', photo], ['media', second])

    // Enough pieces and articles to need a second page of each, and for the Boutique to offer their kinds. A single nose pin is a kind that search engines do not hear of.
    const pieceIds: number[] = []
    for (let i = 1; i <= 26; i++) pieceIds.push(await need('a list piece', '/api/pieces', { name: `List piece ${String(i).padStart(2, '0')}`, slug: `list-piece-${i}`, category: i < 4 ? undefined : i === 4 ? 'Nose pin' : ['Ring', 'Earrings', 'rings '][i % 3], availability: i === 7 ? 'made-to-order' : 'available', images: i % 3 === 0 ? [{ image: second, role: 'hero' }] : [], _status: 'published' }))
    const author = await need('an author', '/api/authors', { name: 'Verification Author', credentials: 'Graduate gemologist (test entry)', biography: 'Writes for the verification run.' })
    const faq = await need('a question', '/api/faqs', { question: 'Is GIA stricter than IGI?', answer: 'Both grade to published standards; a stone is judged by its own report.', _status: 'published' })
    for (let i = 1; i <= 13; i++) await need('a list article', '/api/journal', { title: `List article ${String(i).padStart(2, '0')}`, slug: `list-article-${i}`, summary: `Summary of list article ${i}.`, directAnswer: `Direct answer of list article ${i}.`, author, category: i % 2 ? 'Craft' : 'Guide', publishedOn: `2026-0${(i % 9) + 1}-10T00:00:00.000Z`, _status: 'published' })
    // Entries that are not published, chosen in others that are. Neither their names nor their number may be seen anywhere.
    const hiddenPiece = await need('a piece that is not published', '/api/pieces', { name: 'Not ready 7713 piece', slug: 'not-ready-7713-piece', _status: 'draft' })
    const hiddenArticle = await need('an article that is not published', '/api/journal', { title: 'Not ready 7713 article', slug: 'not-ready-7713-article', summary: 'Not ready 7713 summary.', directAnswer: 'Not ready 7713 answer.', author, _status: 'draft' })
    const hiddenCollection = await need('a collection that is not published', '/api/collections', { name: 'Not ready 7713 collection', slug: 'not-ready-7713-collection', pieces: [pieceIds[0]], _status: 'draft' })
    const hiddenBoutique = await need('a boutique that is not published', '/api/boutiques', { name: 'Not ready 7713 boutique', slug: 'not-ready-7713-boutique', streetAddress: 'Not ready 7713 road', locality: 'Not ready 7713 town', phone: '+91 98470 77130', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'draft' })
    const refers = await fetch(`${base}/api/pieces/${pieceIds[0]}`, { method: 'PATCH', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ collection: hiddenCollection, relatedPieces: [hiddenPiece], _status: 'published' }) })
    if (!refers.ok) throw new Error(`Could not let a piece refer to hidden entries: ${(await refers.text()).slice(0, 300)}`)
    await need('a page that refers to them', '/api/pages', { title: 'Page with hidden entries', slug: 'template-refers', layout: [
      { blockType: 'richText', body: rich('A page without an introduction is described by its first words.') },
      { blockType: 'boutiqueCard', boutiques: [hiddenBoutique] }, { blockType: 'map', boutique: hiddenBoutique }, { blockType: 'pieceSelection', heading: 'Chosen pieces', mode: 'manual', pieces: [hiddenPiece, pieceIds[1]] }, { blockType: 'journalSelection', heading: 'Chosen articles', mode: 'manual', articles: [hiddenArticle] },
    ], _status: 'published' })
    await need('the full article', '/api/journal', {
      title: 'GIA or IGI: which report should you choose?', slug: 'template-article', subtitle: 'What each laboratory grades, and how to read the report.', summary: 'How GIA and IGI reports differ and how to read either.',
      directAnswer: 'Choose the report that comes with the stone you prefer, and read it: both laboratories grade cut, colour, clarity and carat to published standards.', author, category: 'Certification', cover: photo,
      publishedOn: '2026-11-01T00:00:00.000Z', updatedOn: '2026-11-20T00:00:00.000Z', faqs: [faq], relatedPieces: [pieceIds[2]],
      takeaways: [{ text: 'Read the report number against the laboratory’s own records.' }, { text: 'Compare stones, not laboratories.' }],
      sources: [{ title: 'GIA: the 4Cs', url: 'https://4cs.gia.edu/' }, { title: 'A source without a link' }],
      layout: [
        { blockType: 'richText', body: rich('The first paragraph of the article body.', 'A second paragraph, to give the page some length.') },
        { blockType: 'comparisonTable', heading: 'At a glance', columns: [{ label: 'GIA' }, { label: 'IGI' }], rows: [{ label: 'Founded', cells: [{ value: '1931' }, { value: '1975' }] }, { label: 'Head office', cells: [{ value: 'Carlsbad' }, { value: 'Antwerp' }] }] },
        { blockType: 'image', media: second, caption: 'A caption inside the article' },
        { blockType: 'pullQuote', quote: 'Compare stones, not laboratories.' },
      ], _status: 'published',
    })
    await need('the minimal article', '/api/journal', { title: 'Minimal article', slug: 'template-article-minimal', summary: 'Only what is required.', directAnswer: 'The shortest possible answer.', author, relatedArticles: [hiddenArticle], relatedPieces: [hiddenPiece], publishedOn: '2020-01-01T00:00:00.000Z', _status: 'published' })
    await need('an article of single words', '/api/journal', { title: 'Gold', slug: 'template-article-word', summary: 'Gold', directAnswer: 'Gold', author, publishedOn: '2019-01-01T00:00:00.000Z', layout: [{ blockType: 'richText', body: rich('Gold') }], _status: 'published' })
    await need('the full collection', '/api/collections', { name: 'Full collection', slug: 'template-collection', season: '2026', concept: rich('The idea behind the collection, in a sentence.'), hero: photo, pieces: [hiddenPiece, ...pieceIds.slice(0, 5)], layout: [{ blockType: 'pullQuote', quote: 'A quote inside the collection.' }], _status: 'published' })
    await need('the minimal collection', '/api/collections', { name: 'Minimal collection', slug: 'template-collection-minimal', _status: 'published' })
    // As many collections as a house may have, some with a picture and some without.
    for (let i = 3; i <= 10; i++) await need('a collection', '/api/collections', { name: `Necklaces and mookuthis ${i}`, slug: `template-collection-${i}`, hero: i % 3 ? photo : undefined, _status: 'published' })
    const personId = await need('a person', '/api/people', { name: 'Verification Person', role: 'Boutique manager (test entry)' })
    await need('the full boutique', '/api/boutiques', {
      name: 'Kirthi, Kochi', slug: 'template-kochi', streetAddress: '34/572, By Pass Road\nPalarivattom', locality: 'Kochi', region: 'Kerala', postalCode: '682024', latitude: 10.0, longitude: 76.3, phone: '+91 98470 86990', whatsapp: '+91 98470 86990', email: 'info@kirthidiamonds.com',
      mapUrl: 'https://www.google.com/maps/place/x', directionsUrl: 'https://www.google.com/maps/dir/x', parking: 'Parking in front of the building.', landmarks: 'On the bypass road.',
      hours: [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' }], exceptions: [{ date: '2030-01-01T00:00:00.000Z', closed: true, note: 'New Year' }],
      exterior: [{ item: photo, caption: 'The entrance' }], interior: [{ item: second }], team: [personId], services: ['Bespoke consultation', 'Resizing'], languages: ['Malayalam', 'English'], _status: 'published',
    })
    await need('the minimal boutique', '/api/boutiques', { name: 'Minimal boutique', slug: 'template-boutique-minimal', streetAddress: '1 Test Road', locality: 'Calicut', phone: '+91 98470 86002', hours: [{ days: ['Monday', 'Wednesday', 'Friday'], opens: '10:00', closes: '19:00' }], _status: 'published' })
    await need('the full page', '/api/pages', { title: 'The Heritage', slug: 'template-heritage', kicker: 'Since 1975', introduction: 'Dealing in diamonds since 1975.', layout: [{ blockType: 'processSteps', heading: 'Three dates', steps: [{ title: 'Nineteen seventy-five', text: 'The family enters the trade.' }, { title: 'Two thousand and six' }] }, { blockType: 'facts' }, { blockType: 'callToAction', heading: 'Start with a conversation', action: 'consultation' }], _status: 'published' })
    // A page that says nothing at all is described by its name and the sentence for the whole site.
    const spoken = await fetch(`${base}/api/globals/site-settings`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ defaultDescription: 'What this test site is about.' }) })
    if (!spoken.ok) throw new Error(`Could not set the sentence for the whole site: ${(await spoken.text()).slice(0, 300)}`)
    await need('the minimal page', '/api/pages', { title: 'Minimal page', slug: 'template-page-minimal', _status: 'published' })
    await need('a page with a wide table', '/api/pages', { title: 'A wide table', slug: 'template-table', layout: [{ blockType: 'comparisonTable', heading: 'Four settings', columns: ['Four-claw', 'Bezel', 'Channel', 'Pavé'].map((label) => ({ label })), rows: [{ label: 'Fluorescence', cells: ['Unchanged', 'Unchanged', 'Unchanged', 'Unchanged'].map((value) => ({ value })) }] }], _status: 'published' })
    await need('a policy', '/api/policies', { title: 'Exchange policy', slug: 'pages/template-policy', summary: 'What can be exchanged, and how.', body: rich('The first clause of the policy.', 'The second clause.'), lastReviewed: '2026-11-15T00:00:00.000Z', _status: 'published' })

    if (!(await until(async () => (await fetch(base + '/template-heritage')).status === 200 && (await fetch(base + '/shop/page/2')).status === 200, 20000, 500))) return fail('The test pages did not appear')
    const read = async (path: string) => { const r = await fetch(base + path, { redirect: 'manual' }); return { status: r.status, html: r.status === 200 ? await r.text() : '' } }

    // What each page must show, and what a minimal entry must not.
    const expect: [string, string[], string[]][] = [
      // Newest first: the last pieces added are on page one, the first on page two.
      ['/shop', ['the boutique', 'pieces', 'list piece 26', 'page 1 of 2', 'next page', 'collections', 'full collection', '2026, 5 pieces', 'minimal collection', 'pieces. ask us about any piece.'], ['list piece 01', 'nothing is listed']],
      ['/shop/page/2', ['list piece 01', 'page 2 of 2', 'previous page'], ['collections', 'list piece 26', 'nothing is listed']],
      ['/shop/kinds/rings', ['rings', 'choose a kind', 'list piece 26', 'list piece 06', 'pieces. ask us about any piece.'], ['list piece 25', 'collections', 'undefined']],
      ['/shop/kinds/nose-pins', ['nose pins', 'one piece. ask us about it.', 'list piece 04'], ['list piece 05', 'next page']],
      ['/shop/ready', ['ready to take home', 'list piece 26'], ['list piece 07', 'collections']],
      ['/shop/collections/template-collection', ['full collection', '2026', 'the idea behind the collection', 'pieces', 'list piece 01', 'a quote inside the collection'], []],
      ['/shop/collections/template-collection-minimal', ['minimal collection', 'no piece of this collection is listed today', 'ask about this collection'], ['pieces', 'film', 'undefined']],
      ['/journal', ['the journal', 'gia or igi', 'page 1 of 2', 'next page', 'how gia and igi reports differ', '16 articles, the newest first.'], ['no article is listed']],
      ['/journal/page/2', ['page 2 of 2', 'previous page', 'minimal article'], []],
      ['/journal/template-article', ['gia or igi: which report should you choose?', 'what each laboratory grades', 'verification author', '1 november 2026', 'updated', '20 november 2026', 'min', 'choose the report that comes with the stone', 'the first paragraph of the article body', 'at a glance', 'carlsbad', 'a caption inside the article', 'in short', 'compare stones, not laboratories', 'questions', 'is gia stricter than igi', 'sources', 'gia: the 4cs', 'a source without a link', 'written by', 'graduate gemologist', 'pieces in this article', 'list piece 03', 'read next'], []],
      ['/journal/template-article-minimal', ['minimal article', 'the shortest possible answer', 'verification author', '1 january 2020', 'read next'], ['updated', 'in short', 'questions', 'sources', 'pieces in this article', 'film']],
      ['/journal/template-article-word', ['verification author', 'gold gold', '1 january 2019', 'read next'], ['updated', 'in short', 'questions', 'sources', 'pieces in this article', 'film']],
      ['/template-kochi', ['kirthi, kochi', '34/572, by pass road', 'palarivattom', 'kochi, kerala 682024', 'call +91 98470 86990', 'whatsapp', 'directions', 'opening hours', 'monday to saturday', '10:00 to 19:00', '1 january 2030', 'closed. new year', 'landmarks', 'on the bypass road', 'parking', 'info@kirthidiamonds.com', 'bespoke consultation, resizing', 'malayalam, english', 'the people', 'verification person', 'boutique manager'], []],
      ['/template-boutique-minimal', ['minimal boutique', '1 test road', 'calicut', 'call +91 98470 86002', 'opening hours', 'monday, wednesday and friday', '10:00 to 19:00', 'tuesday, thursday, saturday and sunday', 'closed'], ['monday to friday', 'whatsapp', 'directions', 'finding us', 'at this boutique', 'the people', 'film', 'the boutique\n']],
      ['/template-heritage', ['since 1975', 'the heritage', 'dealing in diamonds since 1975', 'three dates', 'nineteen seventy-five', 'the family enters the trade', 'solitaires', '2 weeks', 'how a piece is priced', 'start with a conversation'], []],
      ['/template-page-minimal', ['minimal page'], ['undefined']],
      ['/template-table', ['four settings', 'four-claw', 'pavé', 'fluorescence'], []],
      ['/template-refers', ['page with hidden entries', 'described by its first words', 'visit', 'find us', 'chosen pieces', 'list piece 02'], ['chosen articles', 'articles\n']],
      // Nothing else is entered for it, so the page does not open a section for the one word “available”; the list says it.
      ['/shop/list-piece-1', ['list piece 01', 'enquire about this piece'], ['the details', 'related pieces', 'collection']],
      ['/contact', ['request a consultation', 'send request', 'the boutiques', 'kirthi, kochi', 'mon to sat, 10:00 to 19:00', 'whatsapp', 'directions', 'open the map', 'minimal boutique', 'mon, wed and fri, 10:00 to 19:00'], ['request has reached us', 'will reply']],
      ['/pages/template-policy', ['exchange policy', 'last reviewed', '15 november 2026', 'what can be exchanged', 'the first clause of the policy', 'the second clause'], []],
    ]
    for (const [path, wants, gones] of expect) {
      const r = await read(path)
      if (r.status !== 200) { fail(`${path} returned ${r.status}`); continue }
      const t = words(r.html)
      for (const w of wants) if (!t.includes(w)) fail(`${path} does not show “${w}”`)
      for (const g of gones) if (t.includes(g.trim())) fail(`${path} shows “${g.trim()}”, which it should not`)
      if (/\bundefined\b|\[object object\]|\bnan\b/.test(t)) fail(`${path} prints junk text`)
      if ((r.html.match(/<h1[\s>]/g) ?? []).length !== 1) fail(`${path} does not have exactly one h1`)
    }
    // An entry that is not published leaves no trace: not on the pages, not in their data, not in the lists for search engines.
    const lists = ['/', '/llms.txt', '/sitemap.xml', '/site-index', '/journal/feed.xml', '/robots.txt']
    for (const path of [...expect.map(([p]) => p), ...lists]) { const at = (await read(path)).html.search(/not[ -]ready[ -]7713|98470 ?77130/i); if (at >= 0) fail(`${path} names an entry that is not published: ${(await read(path)).html.slice(Math.max(0, at - 60), at + 60)}`) }
    for (const path of ['/shop/not-ready-7713-piece', '/journal/not-ready-7713-article', '/shop/collections/not-ready-7713-collection', '/not-ready-7713-boutique']) if ((await read(path)).status !== 404) fail(`${path} is not published and answers ${(await read(path)).status}`)
    // Paging: the pages that exist, and no more.
    if ((await read('/shop/page/3')).status !== 404) fail('/shop/page/3 should not exist with 30 pieces')
    if ((await read('/shop/page/1')).status !== 404) fail('/shop/page/1 should not exist: page one is /shop')
    if ((await read('/journal/page/3')).status !== 404) fail('/journal/page/3 should not exist with 16 articles')
    const shop = await read('/shop')
    const onOne = (shop.html.match(/class="tile"/g) ?? []).length
    if (onOne !== 24) fail(`/shop shows ${onOne} pieces on its first page instead of 24`)
    const sitemap = await (await fetch(base + '/sitemap.xml')).text()
    if (sitemap.includes('/shop/kinds/nose-pins')) fail('A kind with one piece is in the sitemap')
    for (const u of ['/shop/kinds/rings', '/shop/kinds/earrings', '/shop/ready', '/shop/page/2', '/journal/page/2', '/shop/collections/template-collection', '/journal/template-article', '/template-kochi', '/pages/template-policy']) if (!sitemap.includes(`${u}</loc>`)) fail(`${u} is not in the sitemap`)

    // Asked about a piece: the form names it and carries it, with and without the sheet, and a chat begins with its name and page.
    const first = pieceIds[0], asked = (await read(`/contact?piece=${first}`)).html
    if (!asked.includes('Enquiry: List piece 01') || !new RegExp(`name="piece" value="${first}"`).test(asked)) fail('The form opened from a piece does not say or carry which piece it is about')
    if (/Enquiry:/.test((await read('/contact?piece=999999')).html)) fail('The form names a piece that does not exist')
    const onPiece = (await read('/shop/list-piece-1')).html, chat = onPiece.match(/href="https:\/\/wa\.me\/919847086990\?text=([^"]+)"/)
    if (!chat || !/^Hello\. I would like to ask about List piece 01: http\S+\/shop\/list-piece-1$/.test(decodeURIComponent(chat[1]))) fail(`The WhatsApp button of a piece does not begin the chat with its name and page: ${chat ? decodeURIComponent(chat[1]) : 'no button'}`)
    if (!onPiece.includes(`href="/contact?piece=${first}"`)) fail('Without JavaScript the button of a piece leads to a form that does not know the piece')

    // Structured data that the templates promise.
    const art = (await read('/journal/template-article')).html
    for (const [what, re] of [['BlogPosting with an image', /"@type":"BlogPosting"[^<]*"image":"http/], ['a Person for the author', /"@type":"Person","name":"Verification Author"/], ['FAQPage', /"@type":"FAQPage"/], ['article publish time', /property="article:published_time"/], ['its own sharing image', /property="og:image" content="[^"]*pages-photo/]] as const) if (!re.test(art)) fail(`The article page is missing ${what}`)
    const kochi = (await read('/template-kochi')).html
    for (const [what, re] of [['JewelryStore with an image', /"@type":"JewelryStore"[^<]*"image":"http/], ['opening hours', /"openingHoursSpecification"/], ['coordinates', /"@type":"GeoCoordinates","latitude":10/], ['the postal code 682024', /"postalCode":"682024"/]] as const) if (!re.test(kochi)) fail(`The boutique page is missing ${what}`)
    if (/https?:\/\/[^"]*https?:\/\//.test(art + kochi)) fail('Structured data carries a doubled address')

    const browser = await openChromium()
    const paths = expect.map(([p]) => p)
    for (const width of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1024, isMobile: width < 768 })
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('console', (m) => { if (m.type() === 'error' || /hydrat/i.test(m.text())) errors.push(m.text()) })
      page.on('pageerror', (e) => errors.push(String(e)))
      for (const path of paths) {
        errors.length = 0
        await page.goto(base + path, { waitUntil: 'load' })
        await page.waitForTimeout(300)
        await shared(page, path, width, fail)
        if (errors.length) fail(`${path} @${width}: ${errors.slice(0, 2).join(' | ')}`)
        for (const src of await settle(page)) fail(`${path} @${width}: a picture never came: ${src}`)
        if ((width === 390 || width === 1440) && PICTURED.includes(path)) compare(`${path.slice(1).replaceAll('/', '-')}-${width}`, await whole(page), fail, note)
      }
      // The page that somebody meets whose address leads nowhere.
      if (width === 390 || width === 1440) { await page.goto(base + '/no-such-page', { waitUntil: 'load' }); await settle(page); compare(`no-such-page-${width}`, await whole(page), fail, note) }
      // The pager is followed like a visitor would.
      await page.goto(base + '/shop', { waitUntil: 'load' })
      await page.locator('.pager a[rel="next"]').click()
      await page.waitForURL(/\/shop\/page\/2$/, { timeout: 8000 }).catch(() => fail(`@${width}: “Next page” on /shop does not lead to page 2`))
      await ctx.close()
    }
    for (const width of [390, 1440]) {
      const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage()
      for (const path of paths) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        for (const m of await barriers(page)) fail(`${path} @${width}: ${m}`)
      }
    }
    const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage()
    for (const [path, wants] of expect) { await plain.goto(base + path); const t = (await plain.locator('main').innerText()).toLowerCase(); if (!t.includes(wants[0])) fail(`Without JavaScript ${path} does not show “${wants[0]}”`) }

    await chooseAKind(browser, base, fail)

    // The words of The Boutique, The Journal and Contact, written in Pages, take the place of the standard ones.
    const words2 = async (path: string) => words((await read(path)).html)

    // Every ground a section can have, and every width, with the things that can go wrong on them.
    const looks = [
      ...['page', 'stone', 'deep'].map((tone) => ({ blockType: 'callToAction', heading: 'Come and see', label: 'Ask about the setting, the stone and the time', action: 'consultation', tone })),
      ...['wide', 'full'].flatMap((width) => [{ blockType: 'image', media: photo }, { blockType: 'imagePair', first: photo, second }, { blockType: 'gallery', style: 'swipe', items: [{ item: photo }, { item: second }] }, { blockType: 'gallery', style: 'grid', items: [{ item: photo }, { item: second }] }, { blockType: 'richText', body: rich('Words keep their measure.') }, { blockType: 'richText', body: pictured(photo, 'Words keep it above a photograph too.') }, { blockType: 'comparisonTable', columns: [{ label: 'GIA' }, { label: 'IGI' }], rows: [{ label: 'Founded', cells: [{ value: '1931' }, { value: '1975' }] }] }].map((b) => ({ ...b, width }))),
    ]
    // With them what a reader meets inside a text: numbers, an upright photograph, a comparison, dates in words and in figures, more than eight questions in five groups, two of one heading, a source of several lines.
    const upright = await upload('pages-upright.jpg', 260, { alt: 'An upright picture' }, 900, 1200)
    made.push(['media', upright])
    const long = await need('a question with more to read', '/api/faqs', { question: 'How long does a ring take?', answer: 'A solitaire takes 2 weeks, a bridal set 2 to 4 weeks.', detail: rich('A repair takes 3 to 5 days.'), _status: 'published' })
    const dates = [await need('a date in words', '/api/timeline', { year: '20 years ago', title: 'The second boutique opens.' }), await need('several years', '/api/timeline', { year: '2006 to 2010', title: 'The workshop grows.' }), await need('a decade', '/api/timeline', { year: '1990s', title: 'The first pieces are made to order.' })]
    const inText = [
      { blockType: 'richText', body: rich('It weighs 4.2 g and took 2 weeks. The next weighed 12 g and took 3 weeks, open from 10:00 to 19:00, and the third had 24 stones of 1.2 mm, seen in Kochi 682024 within 2 to 4 weeks of the first, or asked about on +91 98470 00001 in 3 days.') },
      { blockType: 'image', media: upright }, { blockType: 'beforeAfter', heading: 'From paper to gold', before: photo, after: second, beforeLabel: 'Drawing', afterLabel: 'Finished piece' }, { blockType: 'timeline', mode: 'manual', entries: dates },
      ...['Visiting', 'Price', 'Certificates', 'Price', 'Repairs'].map((heading) => ({ blockType: 'faqGroup', heading, faqs: [faq, long] })),
      ...['center', 'end'].flatMap((alignment) => [{ blockType: 'beforeAfter', heading: 'Two sides', before: photo, after: second }, { blockType: 'richText', body: pictured(upright, 'The ring as it was drawn.') }, { blockType: 'callToAction', heading: 'Call us', text: 'In daylight and under the lamp we show how one stone differs from the next.', action: 'call' }, { blockType: 'boutiqueCard' }, { blockType: 'people', mode: 'manual', people: [personId] }, { blockType: 'faqGroup', heading: 'Asked here', faqs: [long] }].map((b) => ({ ...b, alignment }))),
    ]
    await need('a page with every ground and width', '/api/pages', { title: 'Every ground and width', slug: 'template-looks', layout: [...looks, ...inText], _status: 'published' })
    await need('an article with every ground and width', '/api/journal', { title: 'Every ground and width in an article', slug: 'template-article-looks', summary: 'A test of the looks.', directAnswer: 'A test of the looks.', author, publishedOn: '2020-01-01T00:00:00.000Z', layout: [...looks, ...inText], sources: [{ title: 'A source whose title is so long that it takes more than one line of an article, on a wide screen as well as on a phone', url: 'https://example.com/report' }, { title: 'A short source' }], _status: 'published' })
    if (!(await until(async () => (await read('/template-looks')).status === 200 && (await read('/journal/template-article-looks')).status === 200, 20000, 500))) return fail('The pages with every ground and width did not appear')
    const eye = await browser.newPage()
    for (const [look, at] of [[standsOut, ['/template-looks', '/journal/template-article-looks']], [widthSettings, ['/template-looks', '/journal/template-article-looks']], [beneathHead, ['/shop', '/journal', '/contact', '/template-heritage', '/template-boutique-minimal']], [beneathBar, ['/pages/template-policy']], [staysPut, ['/template-looks', '/template-kochi']], [stopsInSight, ['/template-kochi']], [oneMainButton, ['/template-heritage']], [wholeWords, ['/shop']],
      [keptTogether, ['/template-looks', '/journal/template-article-looks', '/template-kochi', '/contact']], [toldClosely, ['/journal/template-article-looks']], [linesToPress, ['/template-looks']], [bothEnds, ['/template-looks']], [seenWhole, ['/template-looks']], [yearsWhole, ['/template-looks']], [onOneLevel, ['/contact']]] as const)
      for (const path of at) await look(eye, base + path, (m) => fail(`${path}: ${m}`))
    for (const width of [320, 360, 412]) for (const path of ['/template-table', '/template-looks', '/journal/template-article-looks']) {
      await eye.setViewportSize({ width, height: 800 }); await eye.goto(base + path, { waitUntil: 'load' })
      const is = await eye.evaluate(() => Math.max(innerWidth, document.documentElement.scrollWidth))
      if (is > width) fail(`${path} @${width}: the page is ${is} px wide`)
    }
    for (const path of ['/shop', '/journal', '/template-kochi']) await roomForWords(eye, base + path, (m) => fail(`${path}: ${m}`))
    await yearsWhole(eye, base + '/journal/template-article-looks', (m) => fail(`The dates in an article: ${m}`))
    // The kinds of section that are not on those two pages in the middle and at the end.
    const technique = await need('a technique with an upright photograph', '/api/techniques', { name: 'Hand setting', explanation: 'Each claw is cut for its stone.', photographs: [{ item: upright, caption: 'Held at the bench, before the last of its four claws is closed over the stone and polished' }] })
    const both = await need('a technique with two photographs', '/api/techniques', { name: 'Granulation', explanation: 'Grains of gold are joined with heat alone.', photographs: [{ item: upright, caption: 'Before the fire' }, { item: upright, caption: 'After it' }] })
    await need('a page set to the middle and to the end', '/api/pages', { title: 'In the middle and at the end', slug: 'template-middle', _status: 'published', layout: ['center', 'end'].flatMap((alignment) => [
      { blockType: 'faqGroup', heading: 'Questions', faqs: [faq, long] }, { blockType: 'processSteps', heading: 'Steps', steps: [{ title: 'Drawing', text: 'By hand.' }, { title: 'Setting', text: 'Under the loupe.', media: photo }] }, { blockType: 'timeline', mode: 'manual', entries: dates }, { blockType: 'techniques', mode: 'manual', techniques: [technique, both] },
      { blockType: 'comparisonTable', columns: [{ label: 'GIA' }, { label: 'IGI' }], rows: [{ label: 'Founded', cells: [{ value: '1931' }, { value: '1975' }] }] }, { blockType: 'embed', url: base + '/', title: 'A film' }, { blockType: 'gallery', style: 'sequence', items: [{ item: photo }, { item: upright }], width: 'full' }].map((b) => ({ ...b, alignment }))).concat({ blockType: 'techniques', mode: 'manual', techniques: [technique, both], width: 'full' } as never) })
    if (!(await until(async () => (await read('/template-middle')).status === 200, 20000, 500))) return fail('The page set to the middle and to the end did not appear')
    for (const path of ['/template-looks', '/journal/template-article-looks', '/template-middle']) await movedWhole(eye, base + path, (m) => fail(`${path}: ${m}`))
    // Photographs beside each other, at every width that can be chosen: lying, upright, and cut by their frame.
    const lying = await upload('pages-lying.jpg', 30, { alt: 'A lying picture' }, 2400, 1600)
    made.push(['media', lying])
    const [setter, polisher] = [await need('a setter', '/api/people', { name: 'First Person', role: 'Setter', portrait: lying }), await need('a polisher', '/api/people', { name: 'Second Person', role: 'Polisher', portrait: photo })]
    const year = await need('a year with a photograph', '/api/timeline', { year: '2006', title: 'The house is established.', media: lying })
    const of = (...items: number[]) => items.map((item) => ({ item }))
    await need('a page with photographs beside each other', '/api/pages', { title: 'Photographs beside each other', slug: 'template-beside', _status: 'published', layout: ['text', 'wide', 'full'].flatMap((width) => [
      { blockType: 'hero', heading: 'One photograph', media: lying }, { blockType: 'imagePair', first: photo, second: lying }, { blockType: 'gallery', style: 'grid', items: of(photo, lying) }, { blockType: 'gallery', style: 'grid', items: of(photo, second, lying, photo) }, { blockType: 'gallery', style: 'swipe', items: of(lying, photo) }, { blockType: 'gallery', style: 'sequence', items: of(photo, lying) },
      { blockType: 'imageText', heading: 'Beside words', body: rich('What the photograph shows.'), media: photo }, { blockType: 'processSteps', heading: 'Steps', steps: [{ title: 'Drawing', text: 'By hand.', media: lying }, { title: 'Setting', text: 'Under the loupe.', media: photo }] }, { blockType: 'beforeAfter', before: lying, after: photo }, { blockType: 'people', mode: 'manual', people: [setter, polisher] }, { blockType: 'timeline', mode: 'manual', entries: [year] },
      { blockType: 'techniques', mode: 'manual', techniques: [technique, both] }, { blockType: 'pieceSelection', heading: 'Pieces', mode: 'manual', pieces: pieceIds.slice(0, 3) },
    ].map((b) => ({ ...b, width }))) })
    if (!(await until(async () => (await read('/template-beside')).status === 200, 20000, 500))) return fail('The page with photographs beside each other did not appear')
    for (const path of ['/template-beside', '/template-looks', '/template-kochi', '/shop', '/shop/collections/template-collection', '/journal', '/journal/template-article']) await asLargeAsShown(eye, base + path, (m) => fail(`${path}: ${m}`))
    await widthSettings(eye, base + '/template-middle', (m) => fail(`/template-middle: ${m}`))
    await need('the words of The Boutique', '/api/pages', { title: 'What we make', slug: 'shop', kicker: 'From the bench', introduction: 'Words written for the list of pieces.', layout: [{ blockType: 'callToAction', heading: 'Ask beneath the list', action: 'whatsapp' }], _status: 'published' })
    await need('the words of The Journal', '/api/pages', { title: 'Notes from the bench', slug: 'journal', introduction: 'Words written for the list of articles.', _status: 'published' })
    await need('the words of Contact', '/api/pages', { title: 'Talk to us', slug: 'contact', layout: [{ blockType: 'boutiqueCard' }, { blockType: 'enquiryForm', heading: 'What to write', text: 'Words above the form.', alignment: 'center' }], _status: 'published' })
    // So do the sections of the home page: below the parts of the house, in the order they were put, without the hidden one.
    const homeLayout = ((await (await fetch(base + '/api/globals/home?depth=0', { headers: auth })).json()) as { layout?: unknown[] }).layout ?? []
    await post('/api/globals/home', { layout: [{ blockType: 'pullQuote', quote: 'A sentence for the home page.' }, { blockType: 'pieceSelection', heading: 'Chosen for the home page', mode: 'manual', pieces: [pieceIds[2]] }, { blockType: 'pullQuote', quote: 'Kept back for now.', hidden: true }] })
    if (!(await until(async () => (await words2('/shop')).includes('what we make') && (await words2('/contact')).includes('talk to us') && (await words2('/')).includes('a sentence for the home page'), 20000, 500))) fail('The words written for The Boutique, Contact and the home page did not appear')
    else {
      for (const [path, wants, gones] of [
        ['/', ['celebrated craftsmanship', 'a sentence for the home page', 'chosen for the home page', 'list piece 03'], ['kept back for now']],
        ['/shop', ['from the bench', 'what we make', 'words written for the list of pieces', 'list piece 26', 'ask beneath the list', 'whatsapp kochi'], ['ask us about any piece']],
        ['/shop/page/2', ['what we make', 'list piece 01'], ['words written for the list', 'ask beneath the list']],
        ['/journal', ['notes from the bench', 'words written for the list of articles', 'gia or igi'], ['the newest first']],
        ['/journal/template-article', ['notes from the bench'], ['the journal']],
        ['/contact', ['talk to us', 'kirthi, kochi', 'what to write', 'words above the form', 'send request'], ['the boutiques', 'request a consultation']],
      ] as const) {
        const t = await words2(path)
        for (const w of wants) if (!t.includes(w)) fail(`${path}, with words of its own, does not show “${w}”`)
        for (const g of gones) if (t.includes(g)) fail(`${path}, with words of its own, still shows “${g}”`)
      }
      const own = (await read('/contact')).html
      if ((own.match(/id="enquire-form"/g) ?? []).length !== 1 || own.indexOf('What to write') > own.indexOf('id="enquire-form"')) fail('The form does not stand once, beneath the heading written for it')
      await movedWhole(eye, base + '/contact', (m) => fail(`/contact, with the form in the middle: ${m}`))
      const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })).newPage()
      for (const path of ['/', '/shop', '/journal', '/contact']) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        await shared(page, `${path} with words of its own`, 390, fail)
        for (const m of await barriers(page)) fail(`${path} with words of its own: ${m}`)
      }
      // The sheet, opened for a piece, hands the same words to WhatsApp; opened from the bar, none.
      await page.goto(base + '/shop/list-piece-1', { waitUntil: 'load' })
      const inSheet = async (open: string) => { await page.locator(open).first().click(); await page.waitForTimeout(500); const href = await page.locator('#enquire a[data-chat]').first().getAttribute('href'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); return href ?? '' }
      if (!decodeURIComponent(await inSheet('main [data-open="enquire"]')).includes('List piece 01')) fail('The WhatsApp button in the sheet does not name the piece the sheet was opened for')
      // The button at the foot steps back while the one of the piece is in sight.
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })); await page.waitForTimeout(500)
      if ((await inSheet('.dock [data-context="Consultation request"]')).includes('text=')) fail('The WhatsApp button in the sheet still names a piece although the sheet was opened from the bar')
    }
    await post('/api/globals/home', { layout: homeLayout })
    const byTap: ByTap = async (browser, fail, note) => { await opensAtOnce(browser, base, LISTED, fail, note); await whereItWasLeft(browser, base, LEFT, fail, note) }
    await byTap(browser, fail, note)
    await weighsAhead(browser, base, '/shop', 200, fail, note)
    await browser.close()
    await templatesInWebKit(base, paths, null, shared, fail, note, byTap)
    await lighthouseBudgets(base, ['/shop', '/journal/template-article', '/template-kochi', '/shop/collections/template-collection'], { fail, note, stopped })
    note(`${paths.length} pages from 30 pieces, 16 articles, 10 collections, 2 boutiques, 3 pages and a policy, at ${WIDTHS.join(', ')} px; paging limits; sitemap; structured data; axe; no-JavaScript read; Lighthouse; visual baselines.`)
  })

  await filled('filled-lists', 'Links, words, data, pictures and headers of every page once more, with entries in the lists', base, admin, made.length)

  // Pages first, then the media they showed.
  for (const [collection, id] of [...made.filter(([c]) => c !== 'media'), ...made.filter(([c]) => c === 'media')]) await fetch(base + `/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
  await buyingPages(base, admin, env, { shared, settle, compare })
}

/**
 * Bridal stories, commissions, and the four blocks that show the house: entries with everything filled in, with only what
 * is required, with hostile lengths and with sixty photographs; then the client's consent, and taking a page down.
 * "dev" is for running this function alone against a development server while working on a template. The picture
 * comparisons and Lighthouse are left out there, because they mean nothing.
 */
export async function storyChecks(base: string, admin: { email: string; password: string }, { dev = false } = {}) {
  const { auth, post, send, upload } = await workbench(base, admin)
  const made: [string, number][] = [], id: Record<string, number> = {}
  const need = async (collection: string, data: { slug?: string; [field: string]: unknown }) => {
    const r = await post('/api/' + collection, data)
    if (!r.doc) throw new Error(`Could not create ${data.slug ?? collection}: ${JSON.stringify(r).slice(0, 300)}`)
    made.push([collection, r.doc.id]); if (data.slug) id[data.slug] = r.doc.id
    return r.doc.id
  }
  const picture = async (name: string, hue: number, w: number, h: number, data = {}) => { const m = await upload(`${name}.jpg`, hue, { alt: `Test picture ${name}`, ...data }, w, h); made.push(['media', m]); return m }
  const change = (collection: string, slug: string, data: unknown, { flags = '', who = auth } = {}) => fetch(`${base}/api/${collection}/${id[slug]}${flags}`, { method: 'PATCH', headers: { ...who, 'content-type': 'application/json' }, body: JSON.stringify(data) })
  const read = async (path: string, headers = {}) => { const r = await fetch(base + path, { redirect: 'manual', headers }); return { status: r.status, text: await r.text() } }
  const names = (text: string, path: string) => new RegExp(`${path}(?![\\w-])`).test(text)
  const word = 'Supercalifragilisticexpialidocious'
  // The consent record, what the house notes about a photograph and the blocks hidden by the house hold words that are used nowhere else, and one wedding has a known day, so one trace of them anywhere is found.
  const trace = (text: string) => { const i = text.search(/"(consent|consentPaper|peopleShown|usageRights|aiNote)\\?"|(consent.note|consent.paper|hidden.block|not.finished|people.note).4821|2026-02-14/i); return i < 0 ? null : text.slice(Math.max(0, i - 40), i + 120) }
  const hiddenBlock = { blockType: 'richText', body: rich('HIDDEN-BLOCK-4821'), hidden: true }

  await check('template-stories', 'Bridal stories, commissions and the house blocks: full, minimal, hostile and sixty photographs, at every width', async ({ fail, note, stopped }) => {
    const paper = await send('/api/documents', { name: 'consent-paper-4821.png', type: 'image/png', bytes: await sharp({ create: { width: 40, height: 40, channels: 3, background: '#ffffff' } }).png().toBuffer() }, { title: 'Consent paper 4821', kind: 'Consent' })
    const consent = { confirmed: true, document: paper, notes: 'CONSENT-NOTE-4821' }
    const hero = await picture('story-hero', 28, 2400, 3000, { peopleShown: 'PEOPLE-NOTE-4821', usageRights: 'PEOPLE-NOTE-4821', consentPaper: paper }), one = await picture('story-one', 340, 2000, 3000), two = await picture('story-two', 12, 2400, 3000), lone = await picture('story-lone', 300, 1200, 1600)
    const wide = await picture('story-wide', 200, 3000, 2000, { caption: 'From the library' }), sketch = await picture('story-sketch', 60, 2000, 2600), still = await picture('story-still', 220, 1920, 1080)
    const film = await send('/api/media', { name: 'story-film.webm', type: 'video/webm', bytes: fs.readFileSync('scripts/verify/film.webm') }, { alt: 'A short film of the bench', caption: 'At the bench', poster: still, provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' })
    made.push(['media', film], ['documents', paper])
    Object.assign(id, { hero, paper })
    const shapes = [[900, 600], [600, 900], [600, 900], [600, 800], [900, 600], [900, 500], [600, 900]]
    const sixty: { item: number }[] = []
    for (let i = 0; i < 60; i++) sixty.push({ item: await picture(`many-${i + 1}`, i * 6, shapes[i % 7][0], shapes[i % 7][1]) })
    id.many = sixty[0].item

    const worn = await need('pieces', { name: 'A linked ring', slug: 'template-worn', images: [{ image: sketch }], _status: 'published' })
    const unshown = await need('pieces', { name: 'A piece in draft', slug: 'template-unshown', _status: 'draft' })
    await need('bridal-stories', {
      title: 'Full story', slug: 'template-story', sortOrder: 1, brideName: 'A. N.', venue: 'Family home', location: 'Thrissur', weddingDate: '2026-02-14T12:00:00.000Z', tradition: 'Nair ceremony', featured: true,
      hero, gallery: [{ item: hero, caption: 'On the steps' }, { item: one }, { item: two, caption: 'Before the ceremony' }, { item: wide, caption: 'The chain, laid out', credit: 'Test studio' }, { item: lone }],
      films: [{ item: film }], pieces: [worn, unshown], piecesDescribed: [{ name: 'Earrings', description: 'Made from two stones left over.\nWorn once.', image: two }, { name: 'The older chain', description: 'It belongs to the family.' }],
      sketches: [{ item: sketch, caption: 'The third drawing' }], quote: 'She held it up to the window before she would say anything.', timeTaken: 'Eleven weeks from the first drawing',
      credits: [{ role: 'Photographs', name: 'Test studio', link: 'https://studio.example/' }, { role: 'Film', name: 'Second studio', link: 'second-studio.example/weddings' }, { role: 'Flowers', name: 'A family friend' }],
      layout: [{ blockType: 'richText', body: rich('The first paragraph of the story.', 'The second paragraph.') }, hiddenBlock, { blockType: 'image', media: wide }], consent, _status: 'published',
    })
    // A link that would run a script never gets as far as the page: the admin does not publish it.
    const script = await post('/api/bridal-stories', { title: 'A link that runs a script', slug: 'template-story-script', credits: [{ role: 'Henna', name: 'An artist', link: 'javascript:alert(1)' }], consent, _status: 'published' })
    if (script.doc) { made.push(['bridal-stories', script.doc.id]); fail('A story can be published with a link that runs a script') }
    else if (!JSON.stringify(script).includes('credits.0.link')) fail(`A story with a link that runs a script is refused for another reason: ${JSON.stringify(script).slice(0, 200)}`)
    await need('bridal-stories', { title: 'Told in blocks', slug: 'template-story-blocks', layout: [{ blockType: 'richText', body: rich('Words before the first picture.') }, { blockType: 'image', media: one, hidden: true }, { blockType: 'richText', body: rich('Words on a dark ground.'), tone: 'deep' }, { blockType: 'image', media: wide }, { blockType: 'bridalSelection', heading: 'Other stories', mode: 'latest', limit: 24 }], gallery: [{ item: two }, { item: lone }, { item: wide }, { item: still }, { item: wide }], consent, _status: 'published' })
    await need('bridal-stories', { title: 'Hidden story', slug: 'template-story-hidden', sortOrder: 2, hero: wide, location: 'Calicut', weddingDate: '2025-12-20T12:00:00.000Z', seo: { noindex: true }, consent, _status: 'published' })
    await need('bridal-stories', { title: 'Minimal story', slug: 'template-story-minimal', sortOrder: 3, consent, _status: 'published' })
    await need('bridal-stories', { title: 'Sixty pictures', slug: 'template-story-sixty', gallery: sixty, consent, _status: 'published' })
    await need('bridal-stories', { title: 'A film of one afternoon', slug: 'template-story-film', hero: film, films: [{ item: film, caption: 'The afternoon, in two minutes' }], consent, _status: 'published' })
    await need('bridal-stories', { title: 'Draft story', slug: 'template-story-draft', quote: 'Only for the house.', consent, _status: 'draft' })
    await change('pieces', 'template-worn', { bridalStories: [id['template-story'], id['template-story-draft']], _status: 'published' })
    await need('bridal-stories', {
      title: `A story with a title far longer than anyone would choose, written at the end of a hurried evening ${word}`, slug: 'template-story-long', brideName: `A bride and every one of her family names ${word}`, venue: 'A venue with a long name', location: word.repeat(3), weddingDate: '2024-05-04T12:00:00.000Z', tradition: 'The ceremonies of three days, in the order they were held',
      hero: one, gallery: [{ item: two, caption: word.repeat(6), credit: word.repeat(3) }, { item: lone, caption: 'Short' }, { item: wide, caption: 'A caption of many words. '.repeat(20) }], quote: `${word.repeat(3)} ${'A quotation that goes on. '.repeat(40)}`,
      piecesDescribed: [{ name: word.repeat(2), description: `${word.repeat(3)} ${'A long description. '.repeat(40)}`, image: lone }, { name: 'A ring' }], sketches: [{ item: sketch }], timeTaken: word.repeat(4), credits: [{ role: word, name: word.repeat(2), link: `https://${'long-address.'.repeat(8)}example/` }], consent, _status: 'published',
    })

    await need('case-studies', {
      title: 'Full commission', slug: 'template-commission', sortOrder: 1, featured: true, brief: rich('The client brought nine stones and an old photograph.'), sketches: [{ item: sketch, caption: 'The drawing she agreed to' }, { item: lone, caption: 'An early idea' }], stoneSelection: rich('Seven of the nine stones were used.'),
      making: [{ title: 'The structure', text: 'Each link was made flat.\nThen it was curved.', media: wide }, { title: 'Polish', text: 'The inside first.' }, { title: 'The last day', media: film }], cad: [{ item: wide, caption: 'The clasp' }], finished: [{ item: hero, caption: 'The collar, finished' }],
      timeTaken: 'Four weeks from the agreed drawing', clientQuote: 'I asked for something quiet, and it is.', layout: [{ blockType: 'richText', body: rich('It came back once, a year later.') }, hiddenBlock], consent, _status: 'published',
    })
    const long = await need('faqs', { question: 'How long does a ring take?', answer: 'A solitaire takes 2 weeks, a bridal set 2 to 4 weeks.', detail: rich('A repair takes 3 to 5 days.'), _status: 'published' })
    await need('case-studies', { title: 'Told only in blocks', slug: 'template-commission-blocks', brief: rich('One ring, for every day.'), layout: [{ blockType: 'richText', body: rich('Words on a coloured ground.'), tone: 'stone' }, { blockType: 'image', media: wide }, { blockType: 'divider' }, { blockType: 'richText', body: rich('Words after a line.') }, ...['start', 'center'].flatMap((alignment) => ['text', 'wide', 'full'].map((width) => ({ blockType: 'richText', body: pictured(wide, 'Words above a photograph.'), alignment, width }))), ...[{ blockType: 'faqGroup', faqs: [long] }, { blockType: 'imageText', heading: 'Beside it', body: rich('Words beside a photograph.'), media: wide }].map((b) => ({ ...b, alignment: 'end' }))], consent, _status: 'published' })
    await need('case-studies', { title: 'Still on paper', slug: 'template-commission-drawn', sortOrder: 2, sketches: [{ item: sketch }], consent, _status: 'published' })
    await need('case-studies', { title: 'Minimal commission', slug: 'template-commission-minimal', consent, _status: 'published' })
    await need('case-studies', { title: 'Draft commission', slug: 'template-commission-draft', consent, _status: 'draft' })
    await need('case-studies', {
      title: `A commission with a title far longer than anyone would choose ${word}`, slug: 'template-commission-long', brief: rich(word.repeat(6), 'A long brief. '.repeat(60)), sketches: [{ item: wide, caption: word.repeat(4) }], stoneSelection: rich(word.repeat(5)),
      making: [{ title: word.repeat(2), text: `${word.repeat(3)} ${'Words. '.repeat(90)}`, media: lone }, ...Array.from({ length: 11 }, (_, i) => ({ title: `Stage ${i + 2}` }))], finished: [{ item: one }], timeTaken: word.repeat(4), clientQuote: 'A long quotation. '.repeat(40), consent, _status: 'published',
    })

    await need('people', { name: 'Second Person', role: 'Polisher', credentials: word.repeat(3), sortOrder: 2 })
    const first = await need('people', { name: 'First Person', role: 'Setter', credentials: 'Thirty years at the bench', biography: 'Sets every stone above one carat.', portrait: two, sortOrder: 1 })
    const today = await need('timeline', { year: 'Today', title: 'Two boutiques.' })
    await need('timeline', { year: '2006', title: 'The house is established.', text: 'The first year of the house.', media: wide })
    const early = await need('timeline', { year: '1975', title: 'The family enters the trade.', media: film })
    const grains = await need('techniques', { name: 'Granulation', explanation: 'Grains of gold are joined with heat alone.', photographs: [{ item: one }, { item: two }], sortOrder: 2 })
    await need('techniques', { name: 'Hand setting', explanation: 'Each prong is cut for the one stone it holds.', photographs: [{ item: wide, caption: 'Under the loupe' }], film, sortOrder: 1 })
    const house = (slug: string, title: string, layout: unknown[]) => need('pages', { title, slug, layout, _status: 'published' })
    await house('template-house', 'The four blocks', [
      { blockType: 'commissionSelection', heading: 'Commissions', mode: 'manual', commissions: [id['template-commission-drawn'], id['template-commission-draft'], id['template-commission']] },
      { blockType: 'timeline', heading: 'Dates', mode: 'all' }, { blockType: 'people', heading: 'The people', mode: 'all' }, { blockType: 'techniques', heading: 'How it is done', mode: 'all' },
    ])
    await house('template-house-chosen', 'Chosen by hand', [{ blockType: 'commissionSelection', mode: 'featured' }, { blockType: 'timeline', mode: 'manual', entries: [today, early] }, { blockType: 'people', mode: 'manual', people: [first] }, { blockType: 'techniques', mode: 'manual', techniques: [grains] }])
    await house('template-house-empty', 'Nothing chosen', [{ blockType: 'commissionSelection', heading: 'Commissions', mode: 'manual' }, { blockType: 'timeline', heading: 'Dates', mode: 'manual' }, { blockType: 'people', heading: 'The people', mode: 'manual' }, { blockType: 'techniques', heading: 'How it is done', mode: 'manual' }])

    // The way back leads home until the page that lists these entries exists, and to that page from then on.
    const back = async (path: string) => (await read(path)).text.match(/<nav class="wrap crumbs"[^>]*><a class="back mono" href="([^"]*)"/)?.[1]
    if (!(await until(async () => (await read('/brides/template-story')).status === 200 && (await read('/bespoke/template-commission')).status === 200, 30000, 500))) return fail('The test story and commission did not appear')
    for (const path of ['/brides/template-story', '/bespoke/template-commission']) if ((await back(path)) !== '/') fail(`${path} should lead back to the home page while the page that lists it does not exist`)
    await house('brides', 'Kirthi Brides', [{ blockType: 'bridalSelection', heading: 'Stories', mode: 'latest', limit: 24 }])
    await house('bespoke', 'Custom Jewellery', [{ blockType: 'commissionSelection', heading: 'Commissions', mode: 'latest', limit: 24 }])
    // Whoever publishes a page goes to see it at once.
    const since = Date.now(), there = async (path: string) => (await read(path)).status === 200
    if (await until(async () => (await there('/brides')) && (await there('/bespoke')), 30000, 500)) note(`A page could be opened ${((Date.now() - since) / 1000).toFixed(1)} s after it was published.`)
    else fail('A page that was published half a minute ago still cannot be opened')
    if (!(await until(async () => (await back('/brides/template-story')) === '/brides' && (await back('/bespoke/template-commission')) === '/bespoke', 30000, 500))) fail('The way back does not lead to the page that lists the stories, or the commissions, once it is published')

    // What each page must show, in this order from top to bottom, and what it must not show.
    const expect: [string, string[], string[]][] = [
      ['/brides/template-story', ['kirthi brides', 'full story', 'a. n. family home, thrissur february 2026 nair ceremony', 'on the steps', 'the first paragraph of the story', 'the second paragraph', 'from the library', 'she held it up to the window', 'photographs', 'before the ceremony', 'the chain, laid out', 'test studio', 'film', 'at the bench', 'the pieces', 'a linked ring', 'earrings', 'made from two stones left over', 'the older chain', 'it belongs to the family', 'drawings and notes', 'the third drawing', 'details', 'how long it took', 'eleven weeks from the first drawing', 'photographs', 'test studio', 'second studio', 'a family friend', 'next story', 'hidden story', 'calicut, 2025', 'start with a conversation', 'the ceremony, the tradition', 'request a bridal consultation'], ['a piece in draft', 'draft story']],
      ['/brides/template-story-minimal', ['minimal story', 'next story', 'start with a conversation'], ['photographs', 'at the bench', 'the pieces', 'drawings', 'how long', 'details']],
      ['/brides/template-story-sixty', ['sixty pictures', 'photographs', 'next story'], ['the pieces', 'drawings', 'how long', 'details']],
      ['/brides/template-story-blocks', ['told in blocks', 'words before the first picture', 'words on a dark ground', 'from the library', 'other stories', 'full story', 'photographs', 'next story'], ['the pieces', 'drawings', 'how long', 'details']],
      ['/brides/template-story-film', ['a film of one afternoon', 'the afternoon, in two minutes', 'next story'], ['photographs', 'the pieces', 'at the bench']],
      ['/brides/template-story-long', ['a story with a title far longer', 'a bride and every one of her family names', 'may 2024', 'a quotation that goes on', 'photographs', 'short', 'the pieces', 'a ring', 'drawings and notes', 'details', 'how long it took', 'next story'], []],
      ['/bespoke/template-commission', ['custom jewellery', 'full commission', 'the brief', 'nine stones and an old photograph', 'from sketch to piece', 'the drawing she agreed to', 'an early idea', 'the choice of stone', 'seven of the nine stones', 'the computer model', 'the clasp', 'the making', '1', 'the structure', 'each link was made flat', '2', 'polish', '3', 'the last day', 'the finished piece', 'the collar, finished', 'how long it took', 'four weeks from the agreed drawing', 'i asked for something quiet', 'it came back once', 'next commission', 'still on paper', 'start with a conversation', 'request a consultation'], ['draft commission']],
      ['/bespoke/template-commission-drawn', ['still on paper', 'sketches', 'next commission'], ['from sketch to piece', 'the brief', 'the finished piece', 'the making', 'the computer model']],
      ['/bespoke/template-commission-minimal', ['minimal commission', 'next commission', 'start with a conversation'], ['the brief', 'from sketch', 'sketches', 'the choice of stone', 'the making', 'the computer model', 'the finished piece', 'how long']],
      ['/bespoke/template-commission-blocks', ['told only in blocks', 'the brief', 'one ring, for every day', 'words on a coloured ground', 'from the library', 'words after a line', 'next commission'], ['sketches', 'the making', 'the finished piece']],
      ['/bespoke/template-commission-long', ['a commission with a title far longer', 'the brief', 'from sketch to piece', 'the choice of stone', 'the making', 'stage 12', 'how long it took', 'a long quotation', 'next commission'], ['the computer model', 'the finished piece']],
      ['/brides', ['kirthi brides', 'stories', 'full story', 'thrissur, 2026', 'hidden story', 'a story with a title far longer', 'minimal story'], ['draft story']],
      // “Latest” is the newest first, whatever number an entry has in its own list.
      ['/bespoke', ['custom jewellery', 'commissions', 'still on paper', 'full commission', 'four weeks from the agreed drawing'], ['draft commission']],
      ['/template-house', ['the four blocks', 'commissions', 'still on paper', 'full commission', 'dates', '1975', 'the family enters the trade', '2006', 'the first year of the house', 'today', 'two boutiques', 'the people', 'first person', 'setter. thirty years at the bench', 'sets every stone', 'second person', 'polisher', 'how it is done', 'hand setting', 'each prong is cut', 'under the loupe', 'granulation', 'joined with heat alone'], ['draft commission']],
      ['/template-house-chosen', ['chosen by hand', 'commissions', 'full commission', 'timeline', 'today', '1975', 'people', 'first person', 'craft techniques', 'granulation'], ['still on paper', '2006', 'second person', 'hand setting']],
      ['/template-house-empty', ['nothing chosen'], ['commissions', 'dates', 'the people', 'how it is done']],
    ]
    const pages: Record<string, string> = {}
    for (const [path, wants, gones] of expect) {
      const r = await read(path)
      if (r.status !== 200) { fail(`${path} returned ${r.status}`); continue }
      const t = words((pages[path] = r.text))
      let at = 0
      for (const w of wants) { const i = t.indexOf(w, at); if (i < 0) fail(t.includes(w) ? `${path} shows “${w}” out of its place` : `${path} does not show “${w}”`); else at = i + w.length }
      for (const g of gones) if (t.includes(g)) fail(`${path} shows “${g}”, which it should not`)
      if (/href="javascript:/i.test(r.text)) fail(`${path} carries a link that runs a script`)
    }
    if (/data-block=/.test(pages['/template-house-empty'] ?? '')) fail('Blocks with nothing to show leave an empty section behind')
    for (const [path, sections] of [['/brides/template-story-minimal', 3], ['/bespoke/template-commission-minimal', 3]] as const) { const n = (pages[path]?.match(/<section/g) ?? []).length; if (n !== sections) fail(`${path} has ${n} sections; only its title, the next one and the invitation should remain`) }
    // The slider lays the drawing over the piece only when both have the same shape. If they do not, both are shown whole, side by side.
    for (const [path, slider] of [['/bespoke/template-commission', true], ['/bespoke/template-commission-long', false]] as const) if (Boolean(pages[path]?.includes('class="compare"')) !== slider) fail(`${path} ${slider ? 'has no slider though the drawing and the piece have one shape' : 'has a slider though the drawing and the piece have different shapes, so one of them is cut'}`)
    if (pages['/brides/template-story-blocks']?.includes('<a class="story" href="/brides/template-story-blocks"')) fail('A selection of stories inside a story lists that story itself')
    for (const link of ['https://studio.example/', 'https://second-studio.example/weddings']) if (!pages['/brides/template-story']?.includes(`href="${link}"`)) fail(`The credits do not link to ${link}`)
    for (const slug of ['/brides/template-story-draft', '/bespoke/template-commission-draft']) if ((await read(slug)).status !== 404) fail(`${slug} is a draft, and a visitor can open it`)
    const wornPage = (await read('/shop/template-worn')).text
    if (!wornPage.includes('href="/brides/template-story"') || wornPage.includes('template-story-draft')) fail('The piece should link to the story it was worn in, and not to a draft')

    // Every story can be reached from any other by following "next", and so can every commission.
    const nextOf = async (path: string) => (await read(path)).text.match(/<div class="next"><a[^>]* href="([^"]+)"/)?.[1]
    for (const [start, prefix] of [['/brides/template-story', '/brides/'], ['/bespoke/template-commission', '/bespoke/']]) {
      const seen = [start]
      for (let p = await nextOf(start); p && !seen.includes(p); p = await nextOf(p)) seen.push(p)
      for (const [p] of expect) if (p.startsWith(prefix) && !seen.includes(p)) fail(`${p} cannot be reached from ${start} by following “next”`)
    }

    // Search engines and assistants: what is open is listed, what is hidden is live but listed nowhere.
    const [sitemap, llms, live] = await Promise.all(['/sitemap.xml', '/llms.txt', '/site-index'].map(async (p) => (await read(p)).text))
    for (const [p] of expect) {
      if (!names(live, p)) fail(`${p} is not in the list of live addresses`)
      if (!names(sitemap, p)) fail(`${p} is not in the sitemap`)
      if (!names(llms, p)) fail(`${p} is not in llms.txt`)
    }
    const hidden = '/brides/template-story-hidden'
    if (!/<meta name="robots" content="noindex/.test((await read(hidden)).text)) fail('A story hidden from search engines does not tell them so')
    if (names(sitemap, hidden) || names(llms, hidden)) fail('A story hidden from search engines is in the sitemap or in llms.txt')
    if (!names(live, hidden)) fail('A story hidden from search engines is not in the list of live addresses, so visitors would not find it either')

    // Structured data and sharing: from the fields, and nothing the fields do not say.
    const data = (path: string, type: string) => [...(pages[path] ?? '').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]) as Record<string, unknown>[]).filter((j) => j['@type'] === type)
    for (const [path, title, trail] of [['/brides/template-story', 'Full story', ['Kirthi Brides', '/brides']], ['/bespoke/template-commission', 'Full commission', ['Custom Jewellery', '/bespoke']]] as const) {
      const [a] = data(path, 'Article') as { headline?: string; image?: string; author?: unknown; datePublished?: unknown }[], films = data(path, 'VideoObject'), [crumbs] = data(path, 'BreadcrumbList') as { itemListElement: { name: string; item: string }[] }[]
      if (a?.headline !== title || !a.image?.includes('story-hero')) fail(`${path} has no Article with its title and its own photograph`)
      if (a?.author || a?.datePublished) fail(`${path} claims an author or a publishing date, which it has no field for`)
      if (a?.image) { const r = await fetch(a.image.replace(/^https?:\/\/[^/]+/, base)); if (!r.ok || /noindex/.test(r.headers.get('x-robots-tag') ?? '')) fail(`The photograph named in the data of ${path} cannot be read by a search engine (${r.status})`) }
      if (films.length !== 1 || !/story-still/.test(String(films[0].thumbnailUrl)) || !/story-film/.test(String(films[0].contentUrl)) || !films[0].uploadDate || !films[0].name) fail(`${path} should describe its one film, with its poster frame, address, name and date; it describes ${films.length}`)
      if (crumbs?.itemListElement.length !== 3 || crumbs.itemListElement[1].name !== trail[0] || !crumbs.itemListElement[1].item.endsWith(trail[1])) fail(`${path} does not say where it stands on the site`)
      if (!/<meta property="og:image" content="[^"]*story-hero/.test(pages[path] ?? '')) fail(`${path} is shared with the generic image instead of its own photograph`)
    }
    if (!/<meta name="description" content="A\. N\., Family home, Thrissur, February 2026/.test(pages['/brides/template-story'] ?? '')) fail('The description of a story does not come from the story')
    if (data('/brides/template-story-minimal', 'VideoObject').length || data('/brides/template-story-minimal', 'Article')[0]?.image) fail('A story with no photograph and no film claims one')
    const persons = data('/template-house', 'Person') as { name: string; jobTitle: string }[]
    if (!['First Person, Setter', 'Second Person, Polisher'].every((p) => persons.some((x) => `${x.name}, ${x.jobTitle}` === p))) fail('The People block does not describe each person with the role')
    if (data('/template-house', 'VideoObject').length !== 2) fail('The film of a date and the film of a technique are not both described')
    if (/"https?:\/\/[^"]*https?:\/\//.test(Object.values(pages).join(''))) fail('Structured data carries a doubled address')

    const browser = await openChromium()
    const paths = expect.map(([p]) => p)
    for (const width of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1024, isMobile: width < 768 })
      const page = await ctx.newPage()
      const errors: string[] = []
      // React needs eval in development only, and the site forbids it. That one notice is not the page's.
      page.on('console', (m) => { if ((m.type() === 'error' || /hydrat/i.test(m.text())) && !(dev && /unsafe-eval/.test(m.text()))) errors.push(m.text()) })
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.addInitScript(() => { const w = window as unknown as { shift: number }; w.shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.shift += e.value }).observe({ type: 'layout-shift', buffered: true }) })
      for (const path of paths) {
        errors.length = 0
        await page.goto(base + path, { waitUntil: 'load' })
        await page.waitForTimeout(300)
        await shared(page, path, width, fail)
        const asked = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/_next/image')).length)
        if (path.endsWith('sixty') && asked > 25) fail(`${path} @${width}: ${asked} pictures are fetched before anyone scrolls`)
        for (const src of await settle(page, 60000)) fail(`${path} @${width}: a picture never came: ${src}`) // a slow machine needs a while to make sixty pictures
        const p = await page.evaluate(() => {
          const out: string[] = [], box = (e: Element) => e.getBoundingClientRect(), all = [...document.querySelectorAll<HTMLImageElement>('main img')]
          const photos = [...document.querySelectorAll<HTMLImageElement>('.photos figure > .media img')]
          for (const i of photos) {
            const { width: w, height: h } = box(i), frame = box(i.closest('.media')!), ratio = Number(i.getAttribute('width')) / Number(i.getAttribute('height'))
            if (!ratio) out.push('a photograph has no width and height, so the page can shift as it loads')
            else if (Math.abs(w / h / ratio - 1) > 0.02) out.push(`a photograph is cropped or stretched: ${Math.round(w)} by ${Math.round(h)}, though its shape is ${ratio.toFixed(2)}`)
            if (Math.abs(frame.width - w) > 1 || Math.abs(frame.height - h) > 1) out.push(`a photograph of ${Math.round(w)} by ${Math.round(h)} stands in a frame of ${Math.round(frame.width)} by ${Math.round(frame.height)}, so it is cut or leaves an empty strip`)
            if (!i.alt) out.push('a photograph has no alt text')
          }
          for (const pair of document.querySelectorAll('.photos .pair')) {
            const [a, b] = [...pair.querySelectorAll('.media')].map(box)
            // On a narrow screen two wide ones stand one under the other, each across the page.
            if (innerWidth < 900 && pair.matches('.wide')) { if (b.top < a.bottom || Math.abs(a.width - b.width) > 1) out.push('two landscape photographs are squeezed side by side on a narrow screen') }
            else if (Math.abs(a.height - b.height) > 2 || a.top !== b.top) out.push('two photographs side by side do not line up')
          }
          const parts = [...document.querySelectorAll('main article section')].filter((e) => box(e).height > 1)
          parts.forEach((e, i) => { const after = [...(parts[i + 1]?.children ?? [])].filter((c) => !c.matches('.vh')); if (/tone-/.test(e.className) && after.length && Math.min(...after.map((c) => box(c).top)) - box(e).bottom < 40) out.push('the part after a coloured band stands right under its edge') })
          for (const line of document.querySelectorAll('main article hr')) { const next = parts.find((e) => line.compareDocumentPosition(e) & 4); if (next && Math.min(...[...next.children].map((c) => box(c).top)) - box(line).bottom < 40) out.push('the part after a line stands right under it') }
          for (const w of document.querySelectorAll('.photos .wide')) { const s = w.closest('.photos')!, c = getComputedStyle(s); if (box(w).width < s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - 2) out.push('a landscape photograph does not go across the page') }
          for (const a of document.querySelectorAll('.photos .alone .media')) if (box(a).height > 702) out.push(`an upright photograph on its own is ${Math.round(box(a).height)}px high`)
          return { out: [...new Set(out)], photos: photos.length, unseen: all.filter((i) => !i.naturalWidth).length, first: all.findIndex((i) => i.loading !== 'lazy'), eager: all.filter((i) => i.loading !== 'lazy' || i.getAttribute('fetchpriority') === 'high').length, shift: (window as unknown as { shift: number }).shift }
        })
        if (errors.length) fail(`${path} @${width}: ${errors.slice(0, 2).join(' | ')}`)
        for (const m of p.out) fail(`${path} @${width}: ${m}`)
        if (p.unseen) fail(`${path} @${width}: ${p.unseen} picture(s) did not load`)
        if (p.shift > 0.02) fail(`${path} @${width}: the page moved while it loaded (${p.shift.toFixed(3)})`)
        if (/^\/(brides|bespoke)\/template-(story|commission)(-long|-sixty|-drawn|-blocks)?$/.test(path) && (p.eager !== 1 || p.first !== 0)) fail(`${path} @${width}: ${p.eager} pictures are loaded with priority; it should be the first one alone`)
        if (path.endsWith('sixty') && p.photos !== 60) fail(`${path} @${width}: ${p.photos} of 60 photographs are shown`)
        const shot = { '/brides/template-story': 'template-story', '/bespoke/template-commission': 'template-commission', '/template-house': 'template-house-blocks', '/brides': 'brides', '/bespoke': 'bespoke' }[path]
        if (!dev && shot && (width === 390 || width === 1440)) compare(`${shot}-${width}`, await whole(page), fail, note)
      }

      if (width === 390 || width === 1440) {
        const viewer = () => page.evaluate(() => { const v = document.getElementById('viewer') as HTMLDialogElement; return v.open ? (v.querySelector('.viewer-caption')?.textContent ?? '') : null })
        await page.goto(base + '/brides/template-story', { waitUntil: 'load' })
        await page.waitForTimeout(500)
        // By tap, and then by keyboard alone: a photograph opens in the viewer with its own caption, and closing it returns to the photograph. How soon is not asked here: a machine with much to do takes its time.
        await page.locator('.photos [data-zoom]').first().click()
        if (!(await until(async () => (await viewer()) === 'On the steps', 3000, 50))) fail(`@${width}: the main photograph did not open in the viewer with its caption`)
        await page.keyboard.press('Escape'); await page.waitForTimeout(500)
        await page.locator('.photos [data-zoom]').first().focus()
        await page.keyboard.press('Tab')
        const reached = await page.evaluate(() => { const e = document.activeElement as HTMLElement; const s = getComputedStyle(e); return { zoom: e.matches('[data-zoom]'), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 } })
        if (!reached.zoom) fail(`@${width}: the next photograph cannot be reached with the Tab key`)
        else if (!reached.ring) fail(`@${width}: a photograph reached with the Tab key does not show that it is selected`)
        await page.keyboard.press('Enter')
        if (!(await until(async () => (await viewer()) !== null, 3000, 50))) fail(`@${width}: Enter does not open the photograph`)
        await page.keyboard.press('Escape')
        if (!(await until(async () => (await viewer()) === null, 3000, 50))) fail(`@${width}: Escape does not close the viewer`)
        if (!(await until(() => page.evaluate(() => Boolean(document.activeElement?.matches('.photos [data-zoom], [data-block] [data-zoom]'))), 3000, 50))) fail(`@${width}: closing the viewer does not return to the photograph`)
        await page.locator('main [data-open="enquire"]').click(); await page.waitForTimeout(600)
        if (!((await page.locator('#enquire [data-context-out]').textContent()) ?? '').includes('Bridal consultation')) fail(`@${width}: the request from a story does not say it is about a bridal consultation`)

        await page.goto(base + '/bespoke/template-commission', { waitUntil: 'load' })
        await page.waitForTimeout(500)
        const split = () => page.locator('.compare').evaluate((c) => getComputedStyle(c).getPropertyValue('--split'))
        const start = await split()
        await page.locator('.compare input').focus()
        for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft')
        if ((await split()) === start) fail(`@${width}: the arrow keys do not move the slider between the sketch and the piece`)
      }
      await ctx.close()
    }

    for (const width of [390, 1440]) {
      const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage()
      for (const path of paths) {
        await page.goto(base + path, { waitUntil: dev ? 'load' : 'networkidle' })
        for (const m of await barriers(page)) fail(`${path} @${width}: ${m}`)
      }
    }
    const eye = await browser.newPage()
    for (const path of ['/brides', '/bespoke', '/template-house']) await roomForWords(eye, base + path, (m) => fail(`${path}: ${m}`))
    for (const look of [widthSettings, movedWhole]) await look(eye, base + '/bespoke/template-commission-blocks', (m) => fail(`/bespoke/template-commission-blocks: ${m}`))
    for (const path of ['/brides/template-story', '/bespoke/template-commission', '/brides', '/bespoke', '/template-house']) await asLargeAsShown(eye, base + path, (m) => fail(`${path}: ${m}`))
    // Without JavaScript everything is there to read and to see, and a film can still be played.
    const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage()
    for (const [path, wants] of expect) {
      await plain.goto(base + path)
      const t = (await plain.locator('main').innerText()).toLowerCase().replace(/\s+/g, ' ')
      for (const w of wants) if (!t.includes(w)) fail(`Without JavaScript ${path} does not show “${w}”`)
    }
    for (const [path, what, count] of [['/brides/template-story', '.photos img', 6], ['/brides/template-story-sixty', '.photos img', 60], ['/brides/template-story', 'video[controls][poster]', 1], ['/brides/template-story-film', 'video', 1], ['/bespoke/template-commission', '.compare img', 2]] as const) { await plain.goto(base + path); const n = await plain.locator(what).count(); if (n !== count) fail(`Without JavaScript ${path} has ${n} of ${count} ${what}`) }
    const byTap: ByTap = (browser, fail, note) => opensAtOnce(browser, base, CLIENTS, fail, note)
    if (!dev) await byTap(browser, fail, note)
    await browser.close()

    if (!dev) await templatesInWebKit(base, paths, null, shared, fail, note, byTap)
    if (!dev) await lighthouseBudgets(base, ['/brides/template-story', '/brides/template-story-sixty', '/bespoke/template-commission'], { fail, note, stopped })
    note(`${paths.length} pages at ${WIDTHS.join(', ')} px: the order of the parts, what a minimal entry leaves out, whole photographs laid out in rows, air around coloured bands, sixty of them on one page, nothing moving while they load, one picture with priority, also when it stands in a block; the viewer and the slider by touch and by keyboard; “next” from every story; sitemap, llms.txt and structured data; axe; no-JavaScript read${dev ? '. Picture comparisons and Lighthouse left out on a development server.' : '; Lighthouse; visual baselines.'}`)
  })

  if (!dev) await filled('filled-stories', 'Links, words, data, pictures and headers of every page once more, with stories and commissions', base, admin, made.length)

  await check('consent', 'Consent: no trace of the consent record, of a hidden block or of the day of a wedding reaches a visitor', async ({ fail, note }) => {
    const types = ['bridal-stories', 'case-studies']
    const asked = [
      ...['template-story', 'template-story-hidden', 'template-story-minimal'].map((s) => '/brides/' + s), '/bespoke/template-commission', '/brides', '/bespoke', '/template-house', '/shop/template-worn', '/', '/llms.txt', '/sitemap.xml', '/site-index', '/journal/feed.xml',
      ...types.flatMap((t) => ['', '?depth=5', '?draft=true&depth=2', '?select[consent]=true&depth=2', '?select[consent][notes]=true', '/versions?depth=2', '/versions?select[version]=true'].map((q) => `/api/${t}${q}`)), `/api/bridal-stories/${id['template-story']}?depth=3`, `/api/case-studies/${id['template-commission']}?depth=3`,
      '/api/pieces?depth=4', '/api/pieces?depth=4&populate[bridal-stories][consent]=true', '/api/pages?depth=5', '/api/pages?depth=5&populate[bridal-stories][consent]=true&populate[case-studies][consent]=true', '/api/documents', '/api/documents?depth=2', '/api/media?limit=300&depth=2', '/api/redirects', '/api/audit-log', '/api/documents/file/consent-paper-4821.png',
    ]
    for (const path of asked) {
      const r = await read(encodeURI(path)), found = trace(r.text)
      if (found) fail(`${path} gives away what is not for visitors: ${found}`)
      if (r.status >= 500) fail(`${path} returned ${r.status}`)
      // The pages are made from the database directly. Nobody outside the house needs the API, so it answers nobody outside the house.
      if (path.startsWith('/api/') ? r.status < 400 : r.status !== 200) fail(path.startsWith('/api/') ? `${path} is answered for a visitor (${r.status})` : `${path} returned ${r.status}, so this page was not looked at`)
    }
    // Nor can it be guessed at: asking for entries by what the record says is refused, whether the guess is right or wrong.
    const guesses = types.flatMap((t) => ['where[consent.notes][like]=CONSENT', 'where[consent.confirmed][equals]=true', 'where[consent.document.title][like]=Consent', 'sort=consent.notes'].map((q) => `/api/${t}?${q}`)).concat('/api/pieces?where[bridalStories.consent.notes][like]=CONSENT')
    for (const path of guesses) { const r = await read(encodeURI(path)); if (r.status === 200) fail(`${path} is answered, so what the record says can be guessed`) }
    // Staff see a draft in preview, on the page as it will be. The record is not part of that page either.
    const enter = await fetch(base + '/preview?path=/brides/template-story-draft', { headers: auth, redirect: 'manual' })
    const kept = enter.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
    const draft = await read('/brides/template-story-draft', { ...auth, cookie: kept })
    if (draft.status !== 200 || !draft.text.includes('Only for the house.')) fail(`Staff cannot preview a draft story (${draft.status})`)
    if (trace(draft.text)) fail(`The preview of a story carries its consent record: ${trace(draft.text)}`)
    const out = await read('/brides/template-story-draft', { cookie: kept })
    if (out.status !== 404) fail(`Somebody who once opened a preview and has signed out since still sees drafts (${out.status})`)
    note(`${asked.length} pages, lists and API requests, ${guesses.length} attempts to guess, and the preview: the tick, the document, the notes, the hidden blocks and the day appear in none, and the API answers no visitor.`)
  })

  await check('taking-down', 'Taking down a story and a commission: gone within seconds from everywhere', async ({ fail, note }) => {
    const person = { email: 'contributor@stories.invalid', password: 'verify-stories-C1' }
    await need('users', { ...person, role: 'contributor' })
    const contributor = (await workbench(base, person)).auth
    const places = ['/brides', '/bespoke', '/template-house', '/template-house-chosen', '/shop/template-worn', '/brides/template-story-blocks', '/bespoke/template-commission-blocks', '/sitemap.xml', '/llms.txt', '/site-index']
    for (const [collection, slug, path] of [['bridal-stories', 'template-story', '/brides/template-story'], ['case-studies', 'template-commission', '/bespoke/template-commission']]) {
      const left = async () => { const on = await Promise.all(places.map(async (p) => (names((await read(p)).text, path) ? p : null))); return [...((await read(path)).status === 404 ? [] : [path]), ...on.filter((p): p is string => Boolean(p))] }
      const before = await left()
      if (before.length < 6) fail(`${path} should be shown in more places before it is taken down; it is only at ${before.join(', ')}`)
      // Somebody has begun to change it, and the admin has saved that by itself. The page stays as it is, and it can still be taken down at once.
      const waiting = await change(collection, slug, { title: 'NOT-FINISHED-4821', _status: 'draft' }, { flags: '?draft=true&autosave=true' })
      if (!waiting.ok) fail(`A draft of a change to ${path} cannot be saved (${waiting.status})`)
      if (trace((await read(path)).text)) fail(`${path} shows a change that is only a draft`)
      const byContributor = await change(collection, slug, { _status: 'draft' }, { who: contributor })
      if (byContributor.ok || (await read(path)).status !== 200) fail(`A contributor can take ${path} down (${byContributor.status})`)
      for (const [what, file] of [['photograph', `media/${id.hero}`], ['signed consent', `documents/${id.paper}`]]) { const r = await fetch(`${base}/api/${file}`, { method: 'DELETE', headers: auth }); if (r.ok) fail(`The ${what} of ${path} can be deleted while the page is on the site and a change is waiting`) }
      const t0 = Date.now()
      const r = await change(collection, slug, { _status: 'draft' })
      if (!r.ok) { fail(`${path} could not be taken down (${r.status})`); continue }
      const gone = await until(async () => !(await left()).length, 15000, 500)
      if (!gone) fail(`${path} was taken down, and 15 seconds later it is still at ${(await left()).join(', ')}`)
      else note(`${path} was gone from its own address and ${before.length - 1} other places ${((Date.now() - t0) / 1000).toFixed(1)}s after it was taken down.`)
    }
    // A new address leaves one redirect behind, for these two as for every other page.
    for (const [collection, slug] of [['bridal-stories', 'template-story-minimal'], ['case-studies', 'template-commission-minimal']]) if (!(await change(collection, slug, { slug: slug + '-renamed', _status: 'published' })).ok) fail(`${slug} could not be renamed`)
    for (const path of ['/brides/template-story-minimal', '/bespoke/template-commission-minimal']) if (!(await until(async () => { const r = await fetch(base + path, { redirect: 'manual' }); return r.status === 301 && r.headers.get('location')?.endsWith(path + '-renamed') }, 45000, 1500))) fail(`The old address ${path} does not redirect to the new one`)
    // Once a renamed entry is down, nobody is told any more what it was called: its old address leads nowhere and stands in no list.
    for (const [collection, slug] of [['bridal-stories', 'template-story-minimal'], ['case-studies', 'template-commission-minimal']]) await change(collection, slug, { _status: 'draft' })
    for (const path of ['/brides/template-story-minimal', '/bespoke/template-commission-minimal']) if (!(await until(async () => (await read(path)).status === 404 && !(await read('/site-index')).text.includes(path), 45000, 1500))) fail(`The old address ${path} is still answered or listed after the entry was taken down`)
    // A deleted photograph is gone with the smaller copies the site made of it.
    const file = new URL(((await (await fetch(`${base}/api/media/${id.many}`, { headers: auth })).json()) as { url: string }).url, base).pathname, copy = `/_next/image?url=${encodeURIComponent(file)}&w=640&q=75`
    if ((await read(copy)).status !== 200) fail(`The photograph ${file} is not served to visitors before it is deleted`)
    for (const path of [`bridal-stories/${id['template-story-sixty']}`, `media/${id.many}`]) { const r = await fetch(`${base}/api/${path}`, { method: 'DELETE', headers: auth }); if (!r.ok) fail(`${path} could not be deleted (${r.status})`) }
    if (!(await until(async () => (await read(file)).status !== 200 && (await read(copy)).status !== 200, 15000, 500))) fail(`${file} was deleted, and visitors still get it or a smaller copy of it`)
  })

  // What shows a thing goes before the thing itself: pages, then entries, then the film, the pictures and the paper.
  const order = ['pages', 'bridal-stories', 'case-studies', 'pieces', 'people', 'timeline', 'techniques', 'media', 'documents']
  for (const [collection, n] of made.reverse().sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))) await fetch(`${base}/api/${collection}/${n}`, { method: 'DELETE', headers: auth }).catch(() => {})
}
