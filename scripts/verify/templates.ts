import fs from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { chromium, type Page } from '@playwright/test'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import sharp from 'sharp'
import { check, until } from './lib'
import { lighthouseBudgets, WIDTHS } from './site'

const BASELINES = 'tests/visual'

/** A large, detailed test photograph, so image sizes and load times are measured on something realistic. */
async function testPhoto(hue: number) {
  const w = 2400, h = 3000
  const noise = await sharp({ create: { width: w, height: h, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 28 } } }).blur(1.2).png().toBuffer()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><radialGradient id="g" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="hsl(${hue},25%,78%)"/><stop offset="1" stop-color="hsl(${hue},30%,16%)"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w / 2}" cy="${h * 0.42}" r="${w * 0.2}" fill="none" stroke="#f4f1e8" stroke-width="26"/><path d="M${w * 0.4} ${h * 0.56} L${w / 2} ${h * 0.7} L${w * 0.6} ${h * 0.56} Z" fill="#fff" opacity="0.9"/></svg>`
  return sharp(noise).composite([{ input: Buffer.from(svg), blend: 'overlay' }, { input: Buffer.from(svg), blend: 'soft-light' }]).jpeg({ quality: 90 }).toBuffer()
}

/** Compares a screenshot with its stored baseline. A missing baseline is created and reported, never silently passed. */
function compare(name: string, shot: Buffer, fail: (m: string) => void, note: (m: string) => void) {
  fs.mkdirSync(BASELINES, { recursive: true })
  const file = `${BASELINES}/${name}.png`
  if (!fs.existsSync(file) || process.env.UPDATE_BASELINES) { fs.writeFileSync(file, shot); note(`Baseline ${process.env.UPDATE_BASELINES ? 'updated' : 'created'}: ${file}`); return }
  const a = PNG.sync.read(fs.readFileSync(file)), b = PNG.sync.read(shot)
  if (a.width !== b.width || a.height !== b.height) return fail(`${name}: size changed from ${a.width}×${a.height} to ${b.width}×${b.height}`)
  const diff = new PNG({ width: a.width, height: a.height })
  const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.2 })
  const share = changed / (a.width * a.height)
  if (share > 0.01) { fs.mkdirSync('verify-report/screens', { recursive: true }); fs.writeFileSync(`verify-report/screens/${name}.now.png`, shot); fs.writeFileSync(`verify-report/screens/${name}.diff.png`, PNG.sync.write(diff)); fail(`${name}: ${(share * 100).toFixed(1)}% of the picture differs from its baseline (see verify-report/screens)`) }
}

async function shared(page: Page, path: string, width: number, fail: (m: string) => void) {
  const info = await page.evaluate(() => ({
    hscroll: document.documentElement.scrollWidth > innerWidth + 1,
    h1: document.querySelectorAll('h1').length,
    small: [...document.querySelectorAll('main a, main button, main input:not([type=hidden]):not([type=range]), .dock a, header a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 44 && !e.closest('p:not(.actions), .richtext, li p') }).map((e) => `${(e.textContent ?? '').trim().slice(0, 24)} (${Math.round(e.getBoundingClientRect().height)}px)`),
    junk: (document.querySelector('main') as HTMLElement).innerText.match(/\bundefined\b|\bnull\b|\[object Object\]|NaN/)?.[0] ?? null,
    emptyHeads: [...document.querySelectorAll('main h1, main h2, main h3')].filter((h) => !(h.textContent ?? '').trim()).length,
    emptySections: [...document.querySelectorAll('main section')].filter((s) => (s as HTMLElement).innerText.trim().length === 0 && !s.querySelector('img, video')).length,
  }))
  if (info.hscroll) fail(`${path} @${width}: the page scrolls sideways`)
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
    const media = (await (await fetch(base + `/api/media/${hero}`)).json()) as { url?: string }
    if (!media.url) fail('A complete image is not readable by visitors')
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
    const setRate = (rate22: number) => fetch(base + '/api/globals/gold-rate', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ rate22, rateDate: '2026-12-02T00:00:00.000Z', automatic: false }) })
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
        for (const want of ['Gold, 4.2 g of 18kt', '₹39,942', 'Diamonds', '₹2,50,000', 'Labour', '₹18,000', 'GST at 3%', '₹9,238', 'Price for 2 December 2026', 'PAN or another ID', 'Buy or enquire']) if (!first.includes(want)) fail(`The priced piece does not show “${want}”`)
        if (first.includes('Coloured stones')) fail('The priced piece shows a coloured stones line though it has none')
        const html = await (await fetch(base + '/shop/template-priced')).text()
        if (!/"offers":\{"@type":"Offer","price":317180,"priceCurrency":"INR"/.test(html)) fail('The priced piece does not offer its worked-out price in its Product data')
      }
      // When the gold rate moves, the price follows without anyone touching the piece.
      await setRate(11700)
      if (!(await until(async () => (await page1()).includes('₹3,17,483'), 20000, 500))) fail('After the gold rate moved from 11,615 to 11,700 the price did not move to ₹3,17,483 within 20 seconds')
      else note('Priced piece: ₹3,17,180 at a 22kt rate of 11,615 (18kt 9,510), then ₹3,17,483 within seconds of the rate moving to 11,700.')
    }
    const browser = await chromium.launch()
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
      for (const want of ['Full piece', 'KD-0001', '₹3,50,000', 'Bench card', '18kt', 'BIS hallmarked', 'Round brilliant', '1.01 ct', 'Clarity VS1', 'GIA', 'From sketch to piece', 'Related pieces', 'Minimal piece', 'Four claws']) if (!f.text.toLowerCase().includes(want.toLowerCase())) fail(`@${width}: the full piece does not show “${want}”`)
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
        compare(`piece-full-${width}`, await page.screenshot({ fullPage: true, animations: 'disabled' }), fail, note)
      }

      // The minimal piece: nothing that was left out leaves a trace.
      await page.goto(base + '/shop/template-minimal', { waitUntil: 'load' })
      const m = await page.evaluate(() => ({ text: (document.querySelector('main') as HTMLElement).innerText, imgs: document.querySelectorAll('main article img, main article video').length, gallery: Boolean(document.querySelector('.gallery')), sections: document.querySelectorAll('main article section').length }))
      for (const gone of ['bench card', 'certificate', 'from sketch', 'related pieces', 'the design', 'worn by', '₹', 'ref.', 'gst']) if (m.text.toLowerCase().includes(gone)) fail(`@${width}: the minimal piece still shows “${gone}”`)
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
    for (const want of ['Full piece', 'Bench card', 'Round brilliant', 'GIA']) if (!t.toLowerCase().includes(want.toLowerCase())) fail(`Without JavaScript the piece page does not show “${want}”`)
    if ((await plain.locator('.gallery-track img').count()) !== 3) fail('Without JavaScript the gallery images are missing')
    await browser.close()

    await lighthouseBudgets(base, ['/shop/template-full', '/shop/template-minimal'], fail, note)
    note(`Three entries (full, minimal, very long) at ${WIDTHS.join(', ')} px; viewer, compare slider and enquiry sheet at 390 and 1440; axe at 390 and 1440; no-JavaScript read; Lighthouse; visual baselines.`)
  })

  for (const [collection, id] of made) await fetch(base + `/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
}
