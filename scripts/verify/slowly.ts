import fs from 'node:fs'
import type { Browser } from '@playwright/test'
import sharp from 'sharp'
import { check, openChromium, sleep, until } from './lib'
import { workbench } from './templates'

/** A weak line on a train: 400 kilobits a second to the phone and 150 from it, and 400 ms each way. The phone is a quarter as fast as this machine. */
const LINE = { offline: false, latency: 800, downloadThroughput: 400_000 / 8, uploadThroughput: 150_000 / 8 }, SLOWER = 4
const SCREEN = { width: 390, height: 800 }

/** A phone on that line. */
async function slowPhone(browser: Browser) {
  const context = await browser.newContext({ viewport: SCREEN, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const page = await context.newPage(), talk = await context.newCDPSession(page)
  await talk.send('Network.enable')
  await talk.send('Network.emulateNetworkConditions', LINE)
  await talk.send('Emulation.setCPUThrottlingRate', { rate: SLOWER })
  return { context, page, talk }
}

/** Runs in the page from its first moment on. Five times a second it looks at what somebody has before their eyes, and notes what should not be there, each thing once and with its moment. */
const watch = () => {
  const seen = { faults: {} as Record<string, number>, shift: 0, shifts: [] as string[], looks: 0, slowest: 0 }
  ;(window as unknown as { coming: typeof seen }).coming = seen
  const say = (what: string) => { seen.faults[what] ??= Math.round(performance.now()) }
  const called = (e: Element | null) => e ? `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} “${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 30)}”` : 'nothing'
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; startTime: number; sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[] }[]) {
      if (e.hadRecentInput) continue
      seen.shift += e.value
      seen.shifts.push(`${Math.round(e.startTime)} ms ${e.value.toFixed(4)}: ${e.sources.slice(0, 3).map((s) => `${called(s.node instanceof Element ? s.node : s.node?.parentElement ?? null)} ${Math.round(s.previousRect.top)}→${Math.round(s.currentRect.top)} (${Math.round(s.previousRect.height)}→${Math.round(s.currentRect.height)})`).join('; ')}`)
    }
  }).observe({ type: 'layout-shift', buffered: true })
  setInterval(() => {
    if (!document.body || !performance.getEntriesByType('paint').length) return
    const begun = performance.now()
    seen.looks++
    if (getComputedStyle(document.body).marginTop === '8px') say('the page is shown without its styles')
    const bar = document.querySelector('.bar.top')?.getBoundingClientRect().bottom ?? 0, dock = document.querySelector('.dock'), foot = dock?.getClientRects().length ? dock.getBoundingClientRect().top : innerHeight
    for (const p of document.querySelectorAll<HTMLImageElement | HTMLVideoElement>('main img, main video')) {
      const box = p.closest('.media') ?? p, r = box.getBoundingClientRect(), img = p instanceof HTMLImageElement ? p : null
      if (!box.getClientRects().length) continue
      if (r.height < 24 || r.width < 24) say(`a place without height: ${called(p)} ${Math.round(r.width)}×${Math.round(r.height)}`)
      const there = img ? img.complete && img.naturalWidth > 0 : false, style = getComputedStyle(box)
      if (img && img.complete && !img.naturalWidth && img.currentSrc && r.bottom > 0 && r.top < innerHeight) say(`the sign of a broken picture: ${called(p)}`)
      if (!there && style.backgroundImage === 'none' && /rgba\(.*, 0\)|transparent/.test(style.backgroundColor)) say(`a place without a ground: ${called(p)}`)
    }
    if (!document.querySelector('dialog[open]')) for (const e of document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"]')) {
      const r = e.getClientRects()[0]
      if (!r || r.width < 2 || r.height < 2 || getComputedStyle(e).visibility !== 'visible') continue
      const x = r.left + r.width / 2, y = r.top + r.height / 2, framed = e.closest('.bar, .dock')
      if (x < 0 || x > innerWidth || y < (framed ? 0 : bar) || y > (framed ? innerHeight : foot)) continue
      const top = document.elementFromPoint(x, y)
      if (top && !e.contains(top) && !top.contains(e)) say(`${called(e)} lies under ${called(top)}`)
    }
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange()
    for (let n = texts.nextNode(); n; n = texts.nextNode()) {
      const holder = n.parentElement
      if (!n.textContent?.trim() || !holder || holder.closest('script, style, noscript, select, textarea, [aria-hidden="true"], dialog, .vh, .skip')) continue
      range.selectNodeContents(n)
      const r = range.getBoundingClientRect()
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue
      let light = 1
      for (let b: Element | null = holder; b; b = b.parentElement) { const s = getComputedStyle(b); light *= Number(s.opacity); if (s.visibility !== 'visible') light = 0 }
      if (light < 0.5) say(`words that cannot be seen: ${called(holder)}`)
    }
    seen.slowest = Math.max(seen.slowest, performance.now() - begun)
  }, 200)
}

const rich = (...paras: string[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: paras.map((text) => ({ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] })) } })
const PLENTY = 'The stone was chosen first, and the ring was drawn around it. Four claws hold it, each cut for this one stone, and the band is flat on the inside so that it does not turn on the finger.'

/** One entry of every kind there is a page for, with photographs as heavy as real ones. */
async function furnish(base: string, admin: { email: string; password: string }) {
  const { auth, post, send, upload } = await workbench(base, admin), made: [string, number][] = []
  const need = async (collection: string, data: unknown) => { const r = await post('/api/' + collection, data); if (!r.doc) throw new Error(`Could not create one of ${collection}: ${JSON.stringify(r).slice(0, 300)}`); made.push([collection, r.doc.id]); return r.doc.id }
  const takeAway = async () => { for (const [collection, id] of [...made.filter(([c]) => c !== 'media' && c !== 'documents').reverse(), ...made.filter(([c]) => c === 'media' || c === 'documents').reverse()]) await fetch(`${base}/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {}) }
  try {
    const [ring, hand, drawing, wide, bench, still] = await Promise.all([['slow-ring', 205, 2400, 3000, 'A ring, seen from above', 'The ring'], ['slow-hand', 28, 2400, 3000, 'The ring on a hand', 'On the hand'], ['slow-drawing', 60, 2400, 3000, 'The drawing of the ring', 'The drawing'], ['slow-wide', 190, 3000, 2000, 'A chain, laid out', 'The chain'], ['slow-bench', 340, 2000, 3000, 'A bench with tools', 'The bench'], ['slow-still', 220, 1920, 1080, 'The bench in the film', undefined]].map(async ([name, hue, w, h, alt, caption]) => { const id = await upload(`${name}.jpg`, hue as number, { alt, caption }, w as number, h as number); made.push(['media', id]); return id }))
    const film = await send('/api/media', { name: 'slow-film.webm', type: 'video/webm', bytes: fs.readFileSync('scripts/verify/film.webm') }, { alt: 'A short film of the bench', poster: still, provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' })
    made.push(['media', film])
    const paper = await send('/api/documents', { name: 'slow-paper.png', type: 'image/png', bytes: await sharp({ create: { width: 40, height: 40, channels: 3, background: '#ffffff' } }).png().toBuffer() }, { title: 'Consent for the slow line', kind: 'Consent' })
    made.push(['documents', paper])
    const author = await need('authors', { name: 'Verification Author', credentials: 'Test entry', biography: 'Writes for the verification run.' })
    const faq = await need('faqs', { question: 'How long does a ring take?', answer: 'A solitaire takes two weeks.', _status: 'published' })
    for (const [i, city] of ['Kochi', 'Calicut'].entries()) await need('boutiques', { name: `Slow ${city}`, slug: `slow-${city.toLowerCase()}`, streetAddress: `${i + 1} Test Road`, locality: city, region: 'Kerala', postalCode: '682024', phone: `+91 98470 0000${i}`, whatsapp: `+91 98470 0000${i}`, directionsUrl: 'https://www.google.com/maps/dir/x', mapUrl: 'https://www.google.com/maps/place/x', hours: [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' }], exterior: [{ item: wide }], _status: 'published' })
    const others: number[] = []
    for (const [i, image] of [ring, hand, wide, bench, drawing, ring, hand, bench].entries()) others.push(await need('pieces', { name: `Slow list piece ${i + 1}`, slug: `slow-list-${i + 1}`, images: [{ image }], _status: 'published' }))
    await need('pieces', {
      name: 'Solitaire on a slow line', slug: 'slow-piece', reference: 'KD-0001', category: 'Ring', shortDescription: 'A solitaire ring made for one stone.', description: rich(PLENTY), designStory: rich(PLENTY),
      images: [{ image: ring, role: 'hero' }, { image: hand, role: 'on-body' }, { image: drawing, role: 'sketch' }], film, metal: 'Gold', purity: '18kt', grossWeight: 4.2, netWeight: 3.9, dimensions: '6.5 mm head', sizes: 'Made to size', hallmark: 'BIS hallmarked',
      stones: [{ type: 'Diamond', shape: 'Round brilliant', carat: 1.01, colour: 'F', clarity: 'VS1', cut: 'Excellent', count: 1, setting: 'Four-claw' }], certificateLab: 'GIA', certificateNumber: '0000000000', availability: 'made-to-order', leadTime: '2 weeks', care: 'Clean with a soft brush.', price: 350000, relatedPieces: others.slice(0, 2), _status: 'published',
    })
    for (const [i, hero] of [wide, ring, undefined].entries()) await need('collections', { name: `Slow collection ${i + 1}`, slug: `slow-collection-${i + 1}`, season: '2026', concept: rich('The idea behind the collection.'), hero, pieces: others.slice(i * 2, i * 2 + 3), _status: 'published' })
    await need('journal', {
      title: 'How a ring is made for one stone', slug: 'slow-article', subtitle: 'From the first drawing to the last polish.', summary: 'How a ring is made.', directAnswer: 'A ring for one stone is drawn around that stone, cast in gold, set by hand and polished. It takes about two weeks.', author, category: 'Craft', cover: wide, publishedOn: '2026-11-01T00:00:00.000Z', faqs: [faq], relatedPieces: others.slice(0, 2),
      layout: [{ blockType: 'richText', body: rich(PLENTY, PLENTY) }, { blockType: 'image', media: hand, caption: 'On the hand' }, { blockType: 'pullQuote', quote: 'The stone was chosen first.' }, { blockType: 'gallery', style: 'swipe', items: [{ item: ring }, { item: bench }, { item: drawing }] }, { blockType: 'richText', body: rich(PLENTY) }], _status: 'published',
    })
    const consent = { confirmed: true, document: paper }
    await need('bridal-stories', { title: 'A wedding on a slow line', slug: 'slow-story', brideName: 'A. N.', location: 'Thrissur', weddingDate: '2026-02-14T12:00:00.000Z', hero: hand, gallery: [hand, bench, ring, wide, drawing, bench, wide, ring].map((item) => ({ item })), films: [{ item: film }], quote: 'She held it up to the window.', layout: [{ blockType: 'richText', body: rich(PLENTY) }], consent, _status: 'published' })
    await need('pages', {
      title: 'A page with every section', slug: 'slow-page', kicker: 'Test', introduction: 'Every section one after the other.', layout: [
        { blockType: 'hero', kicker: 'A kicker', heading: 'A large heading', text: 'A few words beneath it.', media: wide }, { blockType: 'richText', body: rich(PLENTY) }, { blockType: 'image', media: ring }, { blockType: 'imagePair', first: hand, second: bench }, { blockType: 'gallery', style: 'swipe', items: [{ item: ring }, { item: hand }, { item: drawing }] }, { blockType: 'gallery', style: 'grid', items: [{ item: ring }, { item: hand }, { item: wide }] },
        { blockType: 'beforeAfter', before: drawing, after: ring, beforeLabel: 'Drawing', afterLabel: 'Finished piece' }, { blockType: 'film', film }, { blockType: 'film', film, loop: true }, { blockType: 'imageText', heading: 'Words beside a picture', body: rich(PLENTY), media: hand }, { blockType: 'pullQuote', quote: 'A quotation.' }, { blockType: 'processSteps', heading: 'Three steps', steps: [{ title: 'The first', text: 'Words.', media: drawing }, { title: 'The second' }] },
        { blockType: 'comparisonTable', heading: 'At a glance', columns: [{ label: 'GIA' }, { label: 'IGI' }], rows: [{ label: 'Founded', cells: [{ value: '1931' }, { value: '1975' }] }] }, { blockType: 'pieceSelection', heading: 'Pieces', mode: 'latest', limit: 4 }, { blockType: 'journalSelection', heading: 'Articles', mode: 'latest' }, { blockType: 'bridalSelection', heading: 'Stories', mode: 'latest' }, { blockType: 'faqGroup', heading: 'Questions', faqs: [faq] }, { blockType: 'facts' }, { blockType: 'boutiqueCard' }, { blockType: 'callToAction', heading: 'Start with a conversation', action: 'consultation' }, { blockType: 'enquiryForm', heading: 'Write to us' },
      ], _status: 'published',
    })
    return { takeAway }
  } catch (e) { await takeAway(); throw e }
}

const KINDS = [['home', '/'], ['piece', '/shop/slow-piece'], ['boutique', '/shop'], ['article', '/journal/slow-article'], ['story', '/brides/slow-story'], ['page', '/slow-page'], ['contact', '/contact']] as const

export async function slowLine(base: string, admin: { email: string; password: string }) {
  await check('slow-line', 'A slow line: every kind of page as it comes, its pictures and films, the way from page to page, and what never comes', async ({ fail, note }) => {
    const screens = 'verify-report/screens'
    fs.mkdirSync(screens, { recursive: true })
    const begun = Date.now(), { takeAway } = await furnish(base, admin)
    try {
      for (const [, path] of KINDS) if (!(await until(async () => (await fetch(base + path)).status === 200, 20000, 500))) return fail(`${path} did not appear`)
      // The smaller copies of the pictures are made when they are first asked for. That is this machine's time and not the line's.
      await Promise.all(KINDS.map(async ([, path]) => { const html = await (await fetch(base + path)).text(); for (const url of new Set([...html.matchAll(/\/_next\/image\?url=[^"\s]+/g)].map((m) => m[0].replaceAll('&amp;', '&')))) await (await fetch(base + url, { headers: { accept: 'image/avif,image/webp,*/*' } })).arrayBuffer() }))
      note(`The entries and their pictures were ready after ${((Date.now() - begun) / 1000).toFixed(0)} s.`)
      const browser = await openChromium(), todo = [...KINDS]
      await Promise.all([1, 2, 3].map(async () => { for (let k = todo.shift(); k; k = todo.shift()) {
        const [name, path] = k, { context, page, talk } = await slowPhone(browser), frames: { at: number; data: string }[] = []
        await page.addInitScript(watch)
        talk.on('Page.screencastFrame', (f) => { frames.push({ at: (f.metadata.timestamp ?? 0) * 1000, data: f.data }); void talk.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
        await talk.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: SCREEN.width, maxHeight: SCREEN.height, everyNthFrame: 1 })
        const start = Date.now()
        await page.goto(base + path, { waitUntil: 'commit' })
        const there = () => page.evaluate(() => document.readyState === 'complete' && document.fonts.status === 'loaded' && Boolean(document.querySelector<HTMLElement>('.thread')?.style.transform) && [...document.images].every((i) => { const r = i.getBoundingClientRect(); return !i.getClientRects().length || r.top > innerHeight || r.left > innerWidth || (i.complete && i.naturalWidth > 0) })).catch(() => false)
        const whole = await until(there, 40000, 250), took = Date.now() - start
        while (Date.now() - start < 6200) await sleep(100)
        await sleep(400)
        const told = await page.evaluate(() => ({ ...(window as unknown as { coming: { faults: Record<string, number>; shift: number; shifts: string[]; looks: number; slowest: number } }).coming, origin: performance.timeOrigin, paints: performance.getEntriesByType('paint').map((p) => `${p.name} ${Math.round(p.startTime)}`), files: (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((r) => `${Math.round(r.startTime)}–${Math.round(r.responseEnd)} ${(r.transferSize / 1024).toFixed(0)}K ${r.initiatorType} ${r.name.replace(/^https?:\/\/[^/]+/, '').slice(0, 110)}`), html: (() => { const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming; return `${Math.round(n.responseStart)}–${Math.round(n.responseEnd)} ${(n.transferSize / 1024).toFixed(0)}K, DOM ${Math.round(n.domContentLoadedEventEnd)}, load ${Math.round(n.loadEventEnd)}` })() }))
        await talk.send('Page.stopScreencast')
        note(`${name}: ${whole ? `all there after ${(took / 1000).toFixed(1)} s` : 'NOT all there after 40 s'}; html ${told.html}; ${told.paints.join(', ')}; ${told.looks} looks, the slowest ${told.slowest.toFixed(0)} ms; shift ${told.shift.toFixed(4)}`)
        for (const s of told.shifts) note(`  ${name} shift ${s}`)
        for (const [what, at] of Object.entries(told.faults)) note(`  ${name} ${at} ms: ${what}`)
        for (const f of told.files) note(`  ${name} file ${f}`)
        const at = (ms: number) => frames.filter((f) => f.at <= told.origin + ms).at(-1), blank = await sharp({ create: { width: SCREEN.width, height: SCREEN.height, channels: 3, background: '#ff00ff' } }).png().toBuffer()
        const shot = async (ms: number, w: number, h: number) => { const f = at(ms); return sharp(f ? Buffer.from(f.data, 'base64') : blank).resize(w, h, { fit: 'fill' }).toBuffer() }
        const board = async (file: string, moments: number[], across: number, w: number, h: number) => sharp({ create: { width: across * (w + 10), height: Math.ceil(moments.length / across) * (h + 10), channels: 3, background: '#d08000' } }).composite(await Promise.all(moments.map(async (ms, i) => ({ input: await shot(ms, w, h), left: (i % across) * (w + 10) + 5, top: Math.floor(i / across) * (h + 10) + 5 })))).png().toFile(`${screens}/${file}.png`)
        await board(`slow-${name}`, [1000, 3000, 6000, 60000], 4, SCREEN.width, SCREEN.height)
        await board(`slow-${name}-strip`, Array.from({ length: 30 }, (_, i) => (i + 1) * 400), 10, 156, 320)
        await context.close()
      } }))
    } finally { await takeAway() }
  }, 8 * 60_000)
}
