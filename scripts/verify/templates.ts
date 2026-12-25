import fs from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import sharp from 'sharp'
import { indiaDate } from '../../src/lib/india'
import { check, openChromium, until } from './lib'
import { viewerByKeys } from './keys'
import { difference } from './pictures'
import { reading } from './reading'
import { lighthouseBudgets, WIDTHS } from './site'
import { templatesInWebKit } from './webkit'

const BASELINES = 'tests/visual'

/** A large, detailed test photograph, so image sizes and load times are measured on something realistic. */
async function testPhoto(hue: number) {
  const w = 2400, h = 3000
  const noise = await sharp({ create: { width: w, height: h, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 28 } } }).blur(1.2).png().toBuffer()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><radialGradient id="g" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="hsl(${hue},25%,78%)"/><stop offset="1" stop-color="hsl(${hue},30%,16%)"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w / 2}" cy="${h * 0.42}" r="${w * 0.2}" fill="none" stroke="#f4f1e8" stroke-width="26"/><path d="M${w * 0.4} ${h * 0.56} L${w / 2} ${h * 0.7} L${w * 0.6} ${h * 0.56} Z" fill="#fff" opacity="0.9"/></svg>`
  return sharp(noise).composite([{ input: Buffer.from(svg), blend: 'overlay' }, { input: Buffer.from(svg), blend: 'soft-light' }]).jpeg({ quality: 90 }).toBuffer()
}

/** Pictures below the fold load lazily. Walk the page so every one is asked for, wait until each has arrived, and return to the top:
 *  a screenshot then shows the same thing on every run, not whichever pictures happened to be in time.
 *  Returns the pictures on show that never came. */
export async function settle(page: Page): Promise<string[]> {
  // No named function in here: the runner would wrap it in a helper that does not exist in the page.
  const missing = await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) }
    // A picture inside a closed menu is never asked for, so only those on show are waited for, and none for ever.
    const shown = [...document.images].filter((i) => i.getClientRects().length)
    await Promise.all(shown.map((i) => Promise.race([i.complete ? null : new Promise((r) => { i.onload = i.onerror = r }), new Promise((r) => setTimeout(r, 20000))])))
    // Arrived is not yet drawn: until a picture is decoded the page shows its blurred stand-in.
    await Promise.all(shown.map((i) => Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 10000))])))
    scrollTo(0, 0)
    return shown.filter((i) => !i.complete || !i.naturalWidth).map((i) => i.currentSrc || i.src)
  })
  await page.waitForTimeout(250)
  return missing
}

/** Compares a screenshot with its stored baseline. A missing baseline is created and reported, never silently passed. */
function compare(name: string, shot: Buffer, fail: (m: string) => void, note: (m: string) => void) {
  const file = `${BASELINES}/${name}.png`
  const keep = (what: string, data: Buffer) => { fs.mkdirSync('verify-report/screens', { recursive: true }); fs.writeFileSync(`verify-report/screens/${name}.${what}.png`, data) }
  if (process.env.UPDATE_BASELINES || (!fs.existsSync(file) && !process.env.CI)) {
    fs.mkdirSync(BASELINES, { recursive: true })
    fs.writeFileSync(file, shot)
    return note(`Baseline ${process.env.UPDATE_BASELINES ? 'updated' : 'created'}: ${file}`)
  }
  // On GitHub nobody could keep a new baseline, so there a missing one is a failure. The picture waits in the report.
  if (!fs.existsSync(file)) { keep('now', shot); return fail(`${name}: there is no baseline in ${BASELINES}. Look at the picture in the report and, if it is right, keep it there.`) }
  const a = PNG.sync.read(fs.readFileSync(file)), b = PNG.sync.read(shot)
  if (a.width !== b.width || a.height !== b.height) { keep('now', shot); return fail(`${name}: size changed from ${a.width}×${a.height} to ${b.width}×${b.height}`) }
  const d = difference(a, b)
  if (d.same) return
  keep('now', shot); keep('diff', PNG.sync.write(d.diff))
  fail(`${name}: ${(d.share * 100).toFixed(2)}% of the picture differs from its baseline, most of all near ${d.where}, where ${Math.round(d.square * 100)}% of a square does (see verify-report/screens)`)
}

async function shared(page: Page, path: string, width: number, fail: (m: string) => void) {
  const { cut } = await reading(page)
  if (cut.length) fail(`${path} @${width}: words are cut off: ${cut.slice(0, 3).join('; ')}`)
  const info = await page.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    small: [...document.querySelectorAll('main a, main button, main input:not([type=hidden]):not([type=range]), .dock a, header a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 44 && !e.closest('p:not(.actions), .richtext, li p') }).map((e) => `${(e.textContent ?? '').trim().slice(0, 24)} (${Math.round(e.getBoundingClientRect().height)}px)`),
    junk: (document.querySelector('main') as HTMLElement).innerText.match(/\bundefined\b|\bnull\b|\[object Object\]|NaN/)?.[0] ?? null,
    emptyHeads: [...document.querySelectorAll('main h1, main h2, main h3')].filter((h) => !(h.textContent ?? '').trim()).length,
    emptySections: [...document.querySelectorAll('main section')].filter((s) => (s as HTMLElement).innerText.trim().length === 0 && !s.querySelector('img, video')).length,
  }))
  if (info.h1 !== 1) fail(`${path} @${width}: ${info.h1} h1 elements`)
  if (width < 1024 && info.small.length) fail(`${path} @${width}: touch targets under 44px: ${info.small.slice(0, 4).join(', ')}`)
  if (info.junk) fail(`${path} @${width}: the page prints “${info.junk}”`)
  if (info.emptyHeads) fail(`${path} @${width}: ${info.emptyHeads} empty heading(s)`)
  if (info.emptySections) fail(`${path} @${width}: ${info.emptySections} empty section(s) left on the page`)
}

/**
 * Checks each real page template against content made only for this run, in the throwaway database:
 * one entry with everything filled in, one with only what is required, and one with hostile lengths.
 */
export async function templateChecks(base: string, admin: { email: string; password: string }) {
  const login = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json()) as { token?: string }
  const auth = { authorization: `JWT ${login.token}` }
  const post = async (path: string, data: unknown) => (await (await fetch(base + path, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) })).json()) as { doc?: { id: number }; errors?: unknown }
  const upload = async (name: string, hue: number, data: Record<string, unknown>) => {
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(await testPhoto(hue))], { type: 'image/jpeg' }), name)
    form.append('_payload', JSON.stringify({ provenance: 'original', source: 'Verification run', takenOn: '2026-01-01', ...data }))
    const r = (await (await fetch(base + '/api/media', { method: 'POST', headers: auth, body: form })).json()) as { doc?: { id: number } }
    if (!r.doc) throw new Error('Test upload failed: ' + JSON.stringify(r).slice(0, 300))
    return r.doc.id
  }
  const made: [string, number][] = []

  await check('template-piece', 'Piece page: full, minimal and stress entries at every width', async ({ fail, note }) => {
    const hero = await upload('piece-hero.jpg', 205, { alt: 'A diamond ring, seen from above' })
    const worn = await upload('piece-worn.jpg', 28, { alt: 'The ring on a hand', caption: 'Shown for scale' })
    const sketch = await upload('piece-sketch.jpg', 60, { alt: 'The pencil sketch for the ring' })
    const rich = (text: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] }] } })
    const minimal = await post('/api/pieces', { name: 'Minimal piece', slug: 'template-minimal', _status: 'published' })
    // A visitor gets the photograph and never the record about it, which holds names and rights.
    const media = (await (await fetch(base + `/api/media/${hero}`, { headers: auth })).json()) as { url?: string }
    if (!media.url || !(await fetch(new URL(media.url, base))).ok) fail('A complete photograph does not load for a visitor')
    if ((await fetch(base + `/api/media/${hero}`)).ok) fail('A visitor can read the record of a photograph')
    const long = await post('/api/pieces', { name: 'A piece with an exceptionally long descriptive name that a real catalogue would never use but an import might produce', slug: 'template-long', reference: 'REFERENCE-NUMBER-OF-UNUSUAL-LENGTH-000000000001', shortDescription: 'Supercalifragilisticexpialidocious'.repeat(6), stones: [{ type: 'Diamond', shape: 'Round brilliant with an unusually long shape description', carat: 12.345, count: 144 }], _status: 'published' })
    const full = await post('/api/pieces', {
      name: 'Full piece', slug: 'template-full', reference: 'KD-0001', category: 'Ring', shortDescription: 'A solitaire ring made for one stone.', description: rich('The ring was drawn for the stone it holds.'), designStory: rich('Four claws, cut by hand, hold the stone above a tapered band.'),
      images: [{ image: hero, role: 'hero' }, { image: worn, role: 'on-body' }, { image: sketch, role: 'sketch' }],
      metal: 'Gold', purity: '18kt', grossWeight: 4.2, netWeight: 3.9, dimensions: '6.5 mm head', sizes: 'Made to size', hallmark: 'BIS hallmarked',
      stones: [{ type: 'Diamond', shape: 'Round brilliant', carat: 1.01, colour: 'F', clarity: 'VS1', cut: 'Excellent', count: 1, setting: 'Four-claw' }, { type: 'Diamond', shape: 'Round', carat: 0.12, count: 12, setting: 'Pavé' }],
      certificateLab: 'GIA', certificateNumber: '0000000000', availability: 'made-to-order', leadTime: '2 weeks', care: 'Clean with a soft brush.', sellingMode: 'enquire', price: 350000, priceNote: 'Including GST',
      relatedPieces: minimal.doc ? [minimal.doc.id] : [], _status: 'published',
    })
    // A piece priced from the gold rate: gold at the day's rate, plus stones and labour, plus GST.
    const day = (ago = 0) => indiaDate(new Date(Date.now() - ago * 86400_000))
    const setRate = (rate22: number, date = day()) => fetch(base + '/api/globals/gold-rate', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ rate22, rateDate: `${date}T00:00:00.000Z`, automatic: false }) })
    await setRate(11615)
    const priced = await post('/api/pieces', { name: 'Priced piece', slug: 'template-priced', goldWeight: 4.2, goldPurity: '18kt', diamondValue: 250000, labour: 18000, _status: 'published' })
    if (!priced.doc) return fail('Could not create the priced test piece: ' + JSON.stringify(priced).slice(0, 300))
    made.push(['pieces', priced.doc.id])
    for (const [n, d] of [['minimal', minimal], ['long', long], ['full', full]] as const) { if (!d.doc) return fail(`Could not create the ${n} test piece: ${JSON.stringify(d).slice(0, 300)}`); made.push(['pieces', d.doc.id]) }
    for (const id of [hero, worn, sketch]) made.push(['media', id])
    if (!(await until(async () => (await fetch(base + '/shop/template-full')).status === 200, 15000, 500))) return fail('The test piece did not appear')

    {
      const page1 = async () => (await (await fetch(base + '/shop/template-priced')).text()).replace(/<[^>]+>/g, ' ').replace(/&#x27;|&rsquo;/g, "'").replace(/\s+/g, ' ')
      const first = await until(async () => { const x = await page1(); return x.includes('₹3,17,180') ? x : null }, 15000, 500)
      if (!first) fail('A piece of 4.2 g of 18kt gold at Rs 9,510, Rs 2,50,000 of diamonds and Rs 18,000 labour should cost ₹3,17,180 with 3% GST; the page does not show that')
      else {
        for (const want of ['Gold, 4.2 g of 18kt', '₹39,942', 'Diamonds', '₹2,50,000', 'Labour', '₹18,000', 'GST at 3%', '₹9,238', `Price for ${new Date(day()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`, 'PAN or another ID', 'Enquire about this piece']) if (!first.includes(want)) fail(`The priced piece does not show “${want}”`)
        if (first.includes('Coloured stones')) fail('The priced piece shows a coloured stones line though it has none')
        const html = await (await fetch(base + '/shop/template-priced')).text()
        if (!/"offers":\{"@type":"Offer","price":317180,"priceCurrency":"INR","availability":"https:\/\/schema.org\/InStoreOnly"/.test(html)) fail('The priced piece does not offer its worked-out price, as sold in the boutiques, in its Product data')
        // Nothing can be paid for on the site yet, so no page may speak of it.
        if (/\bbuy\b|buy online|add to|checkout/i.test(first)) fail('The page of a piece speaks of buying although nothing can be bought on the site')
      }
      // When the gold rate moves, the price follows without anyone touching the piece.
      await setRate(11700)
      if (!(await until(async () => (await page1()).includes('₹3,17,483'), 20000, 500))) fail('After the gold rate moved from 11,615 to 11,700 the price did not move to ₹3,17,483 within 20 seconds')
      else note('Priced piece: ₹3,17,180 at a 22kt rate of 11,615 (18kt 9,510), then ₹3,17,483 within seconds of the rate moving to 11,700.')
      // A slip of the finger does not reprice the house.
      const slip = await setRate(1170)
      if (slip.status !== 400) fail(`A gold rate of Rs 1,170 typed by hand was answered ${slip.status}; it should be refused`)
      // A rate that nobody renewed for days makes no price, neither on the page nor for search engines.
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
          text: (document.querySelector('main') as HTMLElement).innerText,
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
        if (width === 390) {
          // The same address answers in AVIF or WebP, whichever the browser says it can read.
          for (const [format, accept] of [['avif', 'image/avif,image/webp,*/*'], ['webp', 'image/webp,*/*']] as const) {
            const r = await fetch(f.first.shown, { headers: { accept } }); const size = (await r.arrayBuffer()).byteLength
            if (r.headers.get('content-type') !== `image/${format}`) fail(`The hero image is not served as ${format.toUpperCase()} to a browser that asks for it (got ${r.headers.get('content-type')})`)
            if (size > 200 * 1024) fail(`The hero image at phone width is ${(size / 1024).toFixed(0)} KB as ${format}, over 200 KB`); else note(`Hero image at phone width, ${format.toUpperCase()}: ${(size / 1024).toFixed(0)} KB.`)
          }
        }
      }
      if (!f.lazy) fail(`@${width}: images below the first are not lazy`)
      for (const want of ['Full piece', 'KD-0001', '₹3,50,000', 'The details', '18kt', 'BIS hallmarked', 'Round brilliant', '1.01 ct', 'Clarity VS1', 'GIA', 'From sketch to piece', 'Related pieces', 'Minimal piece', 'Four claws']) if (!f.text.toLowerCase().includes(want.toLowerCase())) fail(`@${width}: the full piece does not show “${want}”`)
      if (!/"@type":"Product"/.test(f.ld) || !/"image":\[/.test(f.ld)) fail(`@${width}: Product data is missing or has no image`)
      if (/https?:\/\/[^"]*https?:\/\//.test(f.ld)) fail(`@${width}: structured data carries a doubled address`)
      if (width === 390) {
        const ld = JSON.parse(f.ld.slice(f.ld.indexOf('['), f.ld.indexOf(']}]') + 3).replace(/^\[\{"@context":"https:\/\/schema.org","@type":"Product"/, '[{"@context":"https://schema.org","@type":"Product"')) as { image?: string[] }[]
        const img = ld[0]?.image?.[0]
        if (!img) fail('Product data has no image address'); else { const r = await fetch(img.replace(/^https?:\/\/[^/]+/, base)); if (!r.ok) fail(`The Product image address does not load (${r.status})`); if (/noindex/.test(r.headers.get('x-robots-tag') ?? '')) fail('Product images are marked noindex, so image search cannot keep them') }
        const og = await page.locator('meta[property="og:image"]').getAttribute('content')
        if (!og || og.endsWith('/share.png')) fail('The piece is shared with the generic image instead of its own photograph')
      }
      if (/"offers"/.test(f.ld)) fail(`@${width}: a piece sold by enquiry emits an offer`)

      if (width === 390 || width === 1440) {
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
        compare(`piece-full-${width}`, await page.screenshot({ fullPage: true, animations: 'disabled' }), fail, note)
        await viewerByKeys(page, base + '/shop/template-full', (m) => fail(`@${width}: ${m}`))
      }

      // The minimal piece: nothing that was left out leaves a trace.
      await page.goto(base + '/shop/template-minimal', { waitUntil: 'load' })
      const m = await page.evaluate(() => ({ text: (document.querySelector('main') as HTMLElement).innerText, imgs: document.querySelectorAll('main article img, main article video').length, gallery: Boolean(document.querySelector('.gallery')), sections: document.querySelectorAll('main article section').length }))
      for (const gone of ['the details', 'certificate', 'from sketch', 'related pieces', 'the design', 'worn by', '₹', 'ref.', 'gst']) if (m.text.toLowerCase().includes(gone)) fail(`@${width}: the minimal piece still shows “${gone}”`)
      if (m.imgs || m.gallery) fail(`@${width}: the minimal piece shows an empty gallery or image`)
      if (m.sections !== 1) fail(`@${width}: the minimal piece has ${m.sections} sections; only its heading block should remain`)
      if (width === 390) compare('piece-minimal-390', await page.screenshot({ fullPage: true, animations: 'disabled' }), fail, note)
      await ctx.close()
    }

    for (const width of [390, 1440]) {
      const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage()
      for (const path of paths) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
        for (const v of res.violations) fail(`${path} @${width}: ${v.id} (${v.impact}): ${v.help}. ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join('; ')}`)
      }
    }
    // Without JavaScript the whole piece is still there to read.
    const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage()
    await plain.goto(base + '/shop/template-full')
    const t = await plain.locator('main').innerText()
    for (const want of ['Full piece', 'The details', 'Round brilliant', 'GIA']) if (!t.toLowerCase().includes(want.toLowerCase())) fail(`Without JavaScript the piece page does not show “${want}”`)
    if ((await plain.locator('.gallery-track img').count()) !== 3) fail('Without JavaScript the gallery images are missing')
    await browser.close()
    await templatesInWebKit(base, paths, '/shop/template-full', shared, fail, note)

    await lighthouseBudgets(base, ['/shop/template-full', '/shop/template-minimal'], fail, note)
    note(`Three entries (full, minimal, very long) at ${WIDTHS.join(', ')} px; viewer, compare slider and enquiry sheet at 390 and 1440; axe at 390 and 1440; no-JavaScript read; Lighthouse; visual baselines.`)
  })

  await check('template-pages', 'Lists, collection, article, boutique, page and policy: full and minimal entries, paging, every width', async ({ fail, note }) => {
    const rich = (...paras: string[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: paras.map((text) => ({ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] })) } })
    const need = async (what: string, path: string, data: unknown) => { const r = await post(path, data); if (!r.doc) throw new Error(`Could not create ${what}: ${JSON.stringify(r).slice(0, 300)}`); made.push([path.replace('/api/', ''), r.doc.id]); return r.doc.id }
    const photo = await upload('pages-photo.jpg', 190, { alt: 'The front of a boutique', caption: 'The entrance', credit: 'Verification run' })
    const second = await upload('pages-second.jpg', 30, { alt: 'A workbench with tools' })
    made.push(['media', photo], ['media', second])

    // Enough pieces and articles to need a second page of each.
    const pieceIds: number[] = []
    for (let i = 1; i <= 26; i++) pieceIds.push(await need('a list piece', '/api/pieces', { name: `List piece ${String(i).padStart(2, '0')}`, slug: `list-piece-${i}`, images: i % 3 === 0 ? [{ image: second, role: 'hero' }] : [], _status: 'published' }))
    const author = await need('an author', '/api/authors', { name: 'Verification Author', credentials: 'Graduate gemologist (test entry)', biography: 'Writes for the verification run.' })
    const faq = await need('a question', '/api/faqs', { question: 'Is GIA stricter than IGI?', answer: 'Both grade to published standards; a stone is judged by its own report.', _status: 'published' })
    for (let i = 1; i <= 13; i++) await need('a list article', '/api/journal', { title: `List article ${String(i).padStart(2, '0')}`, slug: `list-article-${i}`, summary: `Summary of list article ${i}.`, directAnswer: `Direct answer of list article ${i}.`, author, category: i % 2 ? 'Craft' : 'Guide', publishedOn: `2026-0${(i % 9) + 1}-10T00:00:00.000Z`, _status: 'published' })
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
    await need('the minimal article', '/api/journal', { title: 'Minimal article', slug: 'template-article-minimal', summary: 'Only what is required.', directAnswer: 'The shortest possible answer.', author, publishedOn: '2020-01-01T00:00:00.000Z', _status: 'published' })
    await need('the full collection', '/api/collections', { name: 'Full collection', slug: 'template-collection', season: '2026', concept: rich('The idea behind the collection, in a sentence.'), hero: photo, pieces: pieceIds.slice(0, 5), layout: [{ blockType: 'pullQuote', quote: 'A quote inside the collection.' }], _status: 'published' })
    await need('the minimal collection', '/api/collections', { name: 'Minimal collection', slug: 'template-collection-minimal', _status: 'published' })
    const personId = await need('a person', '/api/people', { name: 'Verification Person', role: 'Boutique manager (test entry)' })
    await need('the full boutique', '/api/boutiques', {
      name: 'Kirthi, Kochi', slug: 'template-kochi', streetAddress: '34/572, By Pass Road\nPalarivattom', locality: 'Kochi', region: 'Kerala', postalCode: '682024', latitude: 10.0, longitude: 76.3, phone: '+91 98470 86990', whatsapp: '+91 98470 86990', email: 'info@kirthidiamonds.com',
      mapUrl: 'https://www.google.com/maps/place/x', directionsUrl: 'https://www.google.com/maps/dir/x', parking: 'Parking in front of the building.', landmarks: 'On the bypass road.',
      hours: [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' }], exceptions: [{ date: '2030-01-01T00:00:00.000Z', closed: true, note: 'New Year' }],
      exterior: [{ item: photo, caption: 'The entrance' }], interior: [{ item: second }], team: [personId], services: ['Bespoke consultation', 'Resizing'], languages: ['Malayalam', 'English'], _status: 'published',
    })
    await need('the minimal boutique', '/api/boutiques', { name: 'Minimal boutique', slug: 'template-boutique-minimal', streetAddress: '1 Test Road', locality: 'Calicut', phone: '+91 98470 86002', hours: [{ days: ['Monday', 'Wednesday', 'Friday'], opens: '10:00', closes: '19:00' }], _status: 'published' })
    await need('the full page', '/api/pages', { title: 'The Heritage', slug: 'template-heritage', kicker: 'Since 1975', introduction: 'Dealing in diamonds since 1975.', layout: [{ blockType: 'processSteps', heading: 'Three dates', steps: [{ title: 'Nineteen seventy-five', text: 'The family enters the trade.' }, { title: 'Two thousand and six' }] }, { blockType: 'facts' }, { blockType: 'callToAction', heading: 'Start with a conversation', action: 'consultation' }], _status: 'published' })
    await need('the minimal page', '/api/pages', { title: 'Minimal page', slug: 'template-page-minimal', _status: 'published' })
    await need('a policy', '/api/policies', { title: 'Exchange policy', slug: 'pages/template-policy', summary: 'What can be exchanged, and how.', body: rich('The first clause of the policy.', 'The second clause.'), lastReviewed: '2026-11-15T00:00:00.000Z', _status: 'published' })

    if (!(await until(async () => (await fetch(base + '/template-heritage')).status === 200 && (await fetch(base + '/shop/page/2')).status === 200, 20000, 500))) return fail('The test pages did not appear')
    const read = async (path: string) => { const r = await fetch(base + path, { redirect: 'manual' }); return { status: r.status, html: r.status === 200 ? await r.text() : '' } }
    const words = (html: string) => html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').toLowerCase()

    // What each page must show, and what a minimal entry must not.
    const expect: [string, string[], string[]][] = [
      // Newest first: the last pieces added are on page one, the first on page two.
      ['/shop', ['the boutique', 'pieces', 'list piece 26', 'page 1 of 2', 'more pieces', 'collections', 'full collection', 'minimal collection', 'pieces. ask us about any piece.'], ['list piece 01', 'nothing is listed']],
      ['/shop/page/2', ['list piece 01', 'page 2 of 2', 'earlier pieces'], ['collections', 'list piece 26', 'nothing is listed']],
      ['/shop/collections/template-collection', ['full collection', '2026', 'the idea behind the collection', 'pieces', 'list piece 01', 'a quote inside the collection'], []],
      ['/shop/collections/template-collection-minimal', ['minimal collection', 'no piece of this collection is listed today', 'ask about this collection'], ['pieces', 'film', 'undefined']],
      ['/journal', ['the journal', 'gia or igi', 'page 1 of 2', 'more articles', 'how gia and igi reports differ', '15 articles, the newest first.'], ['no article is listed']],
      ['/journal/page/2', ['page 2 of 2', 'earlier articles', 'minimal article'], []],
      ['/journal/template-article', ['gia or igi: which report should you choose?', 'what each laboratory grades', 'verification author', '1 november 2026', 'updated', '20 november 2026', 'min', 'choose the report that comes with the stone', 'the first paragraph of the article body', 'at a glance', 'carlsbad', 'a caption inside the article', 'in short', 'compare stones, not laboratories', 'questions', 'is gia stricter than igi', 'sources', 'gia: the 4cs', 'a source without a link', 'written by', 'graduate gemologist', 'pieces in this article', 'list piece 03', 'read next'], []],
      ['/journal/template-article-minimal', ['minimal article', 'the shortest possible answer', 'verification author', '1 january 2020', 'read next'], ['updated', 'in short', 'questions', 'sources', 'pieces in this article', 'film']],
      ['/template-kochi', ['kirthi, kochi', '34/572, by pass road', 'palarivattom', 'kochi, kerala 682024', 'call +91 98470 86990', 'whatsapp', 'directions', 'opening hours', 'monday to saturday', '10:00 to 19:00', '1 january 2030', 'closed. new year', 'landmarks', 'on the bypass road', 'parking', 'info@kirthidiamonds.com', 'bespoke consultation, resizing', 'malayalam, english', 'the people', 'verification person', 'boutique manager'], []],
      ['/template-boutique-minimal', ['minimal boutique', '1 test road', 'calicut', 'call +91 98470 86002', 'opening hours', 'monday, wednesday and friday', '10:00 to 19:00', 'tuesday, thursday, saturday and sunday', 'closed'], ['monday to friday', 'whatsapp', 'directions', 'finding us', 'at this boutique', 'the people', 'film', 'the boutique\n']],
      ['/template-heritage', ['since 1975', 'the heritage', 'dealing in diamonds since 1975', 'three dates', 'nineteen seventy-five', 'the family enters the trade', 'solitaires', '2 weeks', 'how a piece is priced', 'start with a conversation'], []],
      ['/template-page-minimal', ['minimal page'], ['undefined']],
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
    // Paging: the pages that exist, and no more.
    if ((await read('/shop/page/3')).status !== 404) fail('/shop/page/3 should not exist with 30 pieces')
    if ((await read('/shop/page/1')).status !== 404) fail('/shop/page/1 should not exist: page one is /shop')
    if ((await read('/journal/page/3')).status !== 404) fail('/journal/page/3 should not exist with 15 articles')
    const shop = await read('/shop')
    const onOne = (shop.html.match(/class="tile"/g) ?? []).length
    if (onOne !== 24) fail(`/shop shows ${onOne} pieces on its first page instead of 24`)
    const sitemap = await (await fetch(base + '/sitemap.xml')).text()
    for (const u of ['/shop/page/2', '/journal/page/2', '/shop/collections/template-collection', '/journal/template-article', '/template-kochi', '/pages/template-policy']) if (!sitemap.includes(`${u}</loc>`)) fail(`${u} is not in the sitemap`)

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
        if (width === 390 && ['/shop', '/journal/template-article', '/template-kochi', '/template-heritage', '/shop/collections/template-collection'].includes(path)) compare(`${path.replace(/^\//, '').replace(/\//g, '-')}-390`, await page.screenshot({ fullPage: true, animations: 'disabled' }), fail, note)
        if (width === 1440 && ['/shop', '/journal/template-article'].includes(path)) compare(`${path.replace(/^\//, '').replace(/\//g, '-')}-1440`, await page.screenshot({ fullPage: true, animations: 'disabled' }), fail, note)
      }
      // The pager is followed like a visitor would.
      await page.goto(base + '/shop', { waitUntil: 'load' })
      await page.locator('.pager a[rel="next"]').click()
      await page.waitForURL(/\/shop\/page\/2$/, { timeout: 8000 }).catch(() => fail(`@${width}: "More pieces" on /shop does not lead to page 2`))
      await ctx.close()
    }
    for (const width of [390, 1440]) {
      const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage()
      for (const path of paths) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
        for (const v of res.violations) fail(`${path} @${width}: ${v.id} (${v.impact}): ${v.help}. ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join('; ')}`)
      }
    }
    const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage()
    for (const [path, wants] of expect) { await plain.goto(base + path); const t = (await plain.locator('main').innerText()).toLowerCase(); if (!t.includes(wants[0])) fail(`Without JavaScript ${path} does not show “${wants[0]}”`) }

    // The words of The Boutique, The Journal and Contact, written in Pages, take the place of the standard ones.
    const words2 = async (path: string) => words((await read(path)).html)
    await need('the words of The Boutique', '/api/pages', { title: 'What we make', slug: 'shop', kicker: 'From the bench', introduction: 'Words written for the list of pieces.', layout: [{ blockType: 'callToAction', heading: 'Ask beneath the list', action: 'whatsapp' }], _status: 'published' })
    await need('the words of The Journal', '/api/pages', { title: 'Notes from the bench', slug: 'journal', introduction: 'Words written for the list of articles.', _status: 'published' })
    await need('the words of Contact', '/api/pages', { title: 'Talk to us', slug: 'contact', layout: [{ blockType: 'boutiqueCard' }, { blockType: 'enquiryForm', heading: 'What to write', text: 'Words above the form.' }], _status: 'published' })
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
      const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })).newPage()
      for (const path of ['/', '/shop', '/journal', '/contact']) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        await shared(page, `${path} with words of its own`, 390, fail)
        const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
        for (const v of res.violations) fail(`${path} with words of its own: ${v.id} (${v.impact}): ${v.help}. ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join('; ')}`)
      }
      // The sheet, opened for a piece, hands the same words to WhatsApp; opened from the bar, none.
      await page.goto(base + '/shop/list-piece-1', { waitUntil: 'load' })
      const inSheet = async (open: string) => { await page.locator(open).first().click(); await page.waitForTimeout(500); const href = await page.locator('#enquire a[data-chat]').first().getAttribute('href'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); return href ?? '' }
      if (!decodeURIComponent(await inSheet('main [data-open="enquire"]')).includes('List piece 01')) fail('The WhatsApp button in the sheet does not name the piece the sheet was opened for')
      if ((await inSheet('.dock [data-context="Consultation request"]')).includes('text=')) fail('The WhatsApp button in the sheet still names a piece although the sheet was opened from the bar')
    }
    await post('/api/globals/home', { layout: homeLayout })
    await browser.close()
    await templatesInWebKit(base, paths, null, shared, fail, note)
    await lighthouseBudgets(base, ['/shop', '/journal/template-article', '/template-kochi', '/shop/collections/template-collection'], fail, note)
    note(`${paths.length} pages from 30 pieces, 15 articles, 2 collections, 2 boutiques, 2 pages and a policy, at ${WIDTHS.join(', ')} px; paging limits; sitemap; structured data; axe; no-JavaScript read; Lighthouse; visual baselines.`)
  })

  // Pages first, then the media they showed.
  for (const [collection, id] of [...made.filter(([c]) => c !== 'media'), ...made.filter(([c]) => c === 'media')]) await fetch(base + `/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
}
