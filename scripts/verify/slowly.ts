import fs from 'node:fs'
import http from 'node:http'
import type { Browser, CDPSession, Locator, Page } from '@playwright/test'
import sharp from 'sharp'
import { check, closeWithCheck, openChromium, sleep, until } from './lib'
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
const PIECE = '/shop/slow-piece', ARTICLE = '/journal/slow-article', SCREENS = 'verify-report/screens'

/** What becomes of something a page asks for: it waits, never comes, breaks off after a third of it, or is refused. */
type Fate = Promise<unknown> | 'never' | 'cut' | 500 | undefined
/** Something that is let go later. */
const later = () => { let letGo = () => {}; const comes = new Promise<void>((r) => { letGo = r }); return { comes, letGo } }

/** The site behind a door of its own, which keeps back what it is told to. The browser itself is not asked for that: as soon as it is, it forgets what it has already loaded. */
async function door(origin: string) {
  const { host, hostname, port } = new URL(origin), through: string[] = []
  const is = { base: '', through, fate: (_asked: string): Fate => undefined, close: async () => { server.closeAllConnections(); server.close() } }
  const server = http.createServer(async (req, res) => {
    const asked = decodeURIComponent(req.url ?? '/') + (req.headers.rsc ? ' for the next page' : ''), fate = is.fate(asked)
    if (fate === 'never') return
    if (fate === 500) return void res.writeHead(500).end()
    await fate
    const ask = http.request({ hostname, port, path: req.url, method: req.method, headers: { ...req.headers, host } }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers)
      if (fate !== 'cut') return void r.pipe(res).on('finish', () => through.push(asked))
      const parts: Buffer[] = []
      r.on('data', (d) => parts.push(d)).on('end', () => { const all = Buffer.concat(parts); res.write(all.subarray(0, all.length / 3), () => setTimeout(() => res.destroy(), 100)) })
    })
    ask.on('error', () => res.destroy())
    req.pipe(ask)
  })
  await new Promise<void>((ready) => server.listen(0, ready))
  is.base = `http://localhost:${(server.address() as { port: number }).port}`
  return closeWithCheck(is)
}

type Box = { x: number; y: number; width: number; height: number }
/** Pictures beside each other, for the report. */
const board = async (name: string, frames: Buffer[]) => {
  const w = 312, h = 640
  await sharp({ create: { width: frames.length * (w + 10), height: h + 10, channels: 3, background: '#d08000' } }).composite(await Promise.all(frames.map(async (f, i) => ({ input: await sharp(f).resize(w, h, { fit: 'fill' }).toBuffer(), left: i * (w + 10) + 5, top: 5 })))).png().toFile(`${SCREENS}/${name}.png`)
}

type Trial = Awaited<ReturnType<typeof trial>>
/** A phone at a door. What comes late comes late because the door keeps it back, so nothing here depends on how fast the machine is. */
async function trial(browser: Browser, origin: string, say: (m: string) => void) {
  const context = await browser.newContext({ viewport: SCREEN, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), page = await context.newPage(), talk = await context.newCDPSession(page), frames: Buffer[] = []
  const grab = async () => Buffer.from((await talk.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
  const at = async (what: Locator | Box): Promise<Box> => ('x' in what ? what : (await what.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 })
  return {
    page, talk, say, door: await door(origin),
    shot: async () => { frames.push(await grab()) },
    /** How far the light and the dark are apart at a place of the screen, from 0 to 255. One plain colour is 0. And its colour: how much more red there is than blue. */
    ink: async (what: Locator | Box) => {
      const b = await at(what), left = Math.max(0, b.x), top = Math.max(0, b.y), width = Math.min(SCREEN.width, b.x + b.width) - left, height = Math.min(SCREEN.height, b.y + b.height) - top
      if (width < 2 || height < 2) return { light: -1, red: 0 }
      const cut = sharp(await grab()).extract({ left: Math.round(left * 2), top: Math.round(top * 2), width: Math.floor(width * 2), height: Math.floor(height * 2) }), points = (await cut.clone().greyscale().raw().toBuffer()).sort(), { channels } = await cut.clone().stats()
      return { light: points[Math.floor(points.length * 0.98)] - points[Math.floor(points.length * 0.02)], red: channels[0].mean - channels[2].mean }
    },
    swipe: (x: number, y = 0) => talk.send('Input.synthesizeScrollGesture', { x: 195, y: 330, xDistance: x, yDistance: y, speed: 1400, gestureSourceType: 'touch' }),
    done: async (name: string) => { if (frames.length) await board(name, frames); await context.close() },
  }
}

/** The page listens: its script has come. */
const listens = (page: Page) => page.waitForFunction(() => Boolean(document.querySelector<HTMLElement>('.thread')?.style.transform), null, { timeout: 20000 })
/** Pictures in sight that show the browser's sign for a broken one. */
const broken = (page: Page) => page.evaluate(() => [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return i.complete && !i.naturalWidth && i.currentSrc && i.getClientRects().length && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && Number(getComputedStyle(i).opacity) > 0 && getComputedStyle(i).visibility === 'visible' }).map((i) => i.alt || i.src))
const here = (page: Page) => page.evaluate(() => ({ path: location.pathname, title: document.querySelector('main h1')?.textContent ?? '', steps: history.length, y: scrollY }))
const inView = (page: Page) => page.evaluate(() => { const v = document.getElementById('viewer') as HTMLDialogElement, img = v.querySelector<HTMLElement>('.viewer-img')!; return { open: v.open, file: decodeURIComponent(img.style.backgroundImage), count: v.querySelector('.viewer-count')!.textContent, words: v.querySelector('.viewer-caption')!.textContent } })

const TRIALS: [name: string, what: string, run: (t: Trial) => Promise<void>][] = [
  ['gallery', 'The next picture of a gallery, pushed into sight before it has come', async ({ page, door, say, shot, ink, swipe }) => {
    const late = later()
    door.fate = (asked) => (/_next\/image.*slow-(hand|drawing)/.test(asked) ? late.comes : undefined)
    await page.goto(door.base + PIECE); await listens(page); await shot()
    await swipe(-300)
    await page.waitForFunction(() => document.querySelector('.gallery [data-count]')?.textContent === '2', null, { timeout: 5000 }).catch(() => say(`after a swipe the count does not say 2`))
    await sleep(600)
    const second = page.locator('.gallery [data-zoom]').nth(1), before = await second.boundingBox(), empty = await ink(second)
    await shot(); say(`note: before it has come its place shows ${JSON.stringify(empty)}`)
    if (empty.light < 25) say('nothing stands in its place')
    late.letGo()
    if (!(await until(() => second.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), 8000, 100))) say('it never comes')
    await sleep(300); await shot(); say(`note: afterwards ${JSON.stringify(await ink(second))}, ${JSON.stringify(before)} → ${JSON.stringify(await second.boundingBox())}`)
  }],
  ['viewer', 'The viewer, opened and turned on before the fine pictures have come', async ({ page, door, say, shot, ink }) => {
    const fine: Record<string, ReturnType<typeof later>> = { ring: later(), hand: later(), drawing: later() }
    door.fate = (asked) => (/w=1920/.test(asked) ? fine[asked.match(/slow-(\w+)/)?.[1] ?? '']?.comes : undefined)
    await page.goto(door.base + PIECE); await listens(page)
    await until(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.gallery img')].every((i) => i.complete && i.naturalWidth)), 8000, 100)
    const wants = async (when: string, name: string, count: string, words: string, isFine: boolean) => { const v = await inView(page); if (!v.file.includes(`slow-${name}`) || v.count !== count || v.words !== words || v.file.includes('w=1920') !== isFine) say(`${when} it shows ${JSON.stringify(v)}`) }
    const come = (name: string) => until(async () => door.through.some((t) => t.includes('w=1920') && t.includes(`slow-${name}`)), 8000, 50).then(() => sleep(500))
    await page.locator('.gallery [data-zoom]').first().tap(); await sleep(500)
    await wants('Opened before the fine picture has come,', 'ring', '1 of 3', 'The ring', false); await shot()
    await page.locator('#viewer [data-turn="1"]').tap(); await sleep(300)
    await wants('Turned on before the first fine picture has come,', 'hand', '2 of 3', 'On the hand', false); await shot()
    fine.ring.letGo(); await come('ring')
    await wants('When the first fine picture comes after the viewer has been turned on,', 'hand', '2 of 3', 'On the hand', false); await shot()
    fine.hand.letGo(); await come('hand')
    await wants('When its own fine picture has come,', 'hand', '2 of 3', 'On the hand', true); await shot()
    await page.locator('#viewer [data-turn="1"]').tap(); await sleep(300)
    await wants('Turned on once more,', 'drawing', '3 of 3', 'The drawing', false)
    await page.locator('#viewer [data-close]').tap(); await sleep(600)
    fine.drawing.letGo(); await come('drawing')
    if ((await inView(page)).open) say('closed before the fine picture has come, it opens by itself when that comes'); await shot()
    say(`note: closed, the page stands at picture ${await page.locator('.gallery [data-count]').textContent()}`)
    await page.locator('.gallery [data-zoom]').nth(2).tap(); await sleep(700)
    await wants('Opened again,', 'drawing', '3 of 3', 'The drawing', true); await shot()
    say(`note: ${JSON.stringify(await ink(page.locator('.viewer-stage')))}`)
  }],
  ['viewer-empty', 'The viewer, opened when nothing of the picture has come', async ({ page, door, say, shot, ink }) => {
    const late = later()
    door.fate = (asked) => (/_next\/image.*slow-ring/.test(asked) ? late.comes : undefined)
    await page.goto(door.base + PIECE); await listens(page); await sleep(500); await shot()
    await page.locator('.gallery [data-zoom]').first().tap(); await sleep(700); await shot()
    const stage = await ink(page.locator('.viewer-stage')); say(`note: the stage shows ${JSON.stringify(stage)} ${JSON.stringify(await inView(page))}`)
    if (stage.light < 25) say('the viewer is empty')
    late.letGo()
    if (!(await until(async () => (await ink(page.locator('.viewer-stage'))).light > 60, 8000, 300))) say('the picture never comes into the viewer'); await sleep(500); await shot()
  }],
  ['compare', 'A comparison of which one side has come', async ({ page, door, say, shot, ink }) => {
    const late = later()
    door.fate = (asked) => (/_next\/image.*slow-drawing/.test(asked) ? late.comes : undefined)
    await page.goto(door.base + '/slow-page'); await listens(page)
    const both = page.locator('.compare').first(), slide = both.locator('input')
    await both.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(900)
    const b = (await both.boundingBox())!, side = (left: boolean) => ink({ x: b.x + (left ? 8 : b.width * 0.7), y: b.y + 8, width: b.width * 0.22, height: b.height - 16 })
    say(`note: in the middle: left ${JSON.stringify(await side(true))}, right ${JSON.stringify(await side(false))}`); await shot()
    await page.touchscreen.tap(b.x + b.width * 0.9, b.y + b.height / 2); await sleep(500)
    say(`note: pushed to ${await slide.inputValue()}: left ${JSON.stringify(await side(true))}, right ${JSON.stringify(await side(false))}`); await shot()
    late.letGo(); await sleep(1500)
    say(`note: all there: left ${JSON.stringify(await side(true))}`); await shot()
  }],
  ['film', 'A film, before anything of it has come', async ({ page, door, say, shot, ink, swipe }) => {
    const late = later()
    door.fate = (asked) => (/\.webm/.test(asked) ? late.comes : undefined)
    await page.goto(door.base + '/shop'); await listens(page)
    await page.goto(door.base + PIECE); await listens(page)
    for (let i = 0; i < 3; i++) { await swipe(-300); await sleep(700) }
    const film = page.locator('.gallery video'), state = () => film.evaluate((v: HTMLVideoElement) => ({ paused: v.paused, ready: v.readyState, net: v.networkState, error: v.error?.message, poster: decodeURIComponent(v.poster).slice(-40) }))
    say(`note: at rest ${JSON.stringify(await state())} ${JSON.stringify(await ink(film))}`); await shot()
    const b = (await film.boundingBox())!
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(900)
    say(`note: tapped in the middle ${JSON.stringify(await state())} ${JSON.stringify(await ink(film))}`); await shot()
    if ((await state()).paused) { await film.evaluate((v: HTMLVideoElement) => { void v.play().catch(() => {}) }); await sleep(900); say(`note: played ${JSON.stringify(await state())} ${JSON.stringify(await ink(film))}`); await shot() }
    await page.goBack(); await sleep(1200); say(`note: gone back to ${JSON.stringify(await here(page))}`); await shot()
    late.letGo()
  }],
  ['loop', 'A film that goes round, before anything of it has come', async ({ page, door, say, shot, ink }) => {
    const late = later()
    door.fate = (asked) => (/\.webm/.test(asked) ? late.comes : undefined)
    await page.goto(door.base + '/slow-page'); await listens(page)
    const loop = page.locator('.loop').first(), button = loop.locator('button'), state = () => loop.locator('video').evaluate((v: HTMLVideoElement) => ({ paused: v.paused, ready: v.readyState }))
    await loop.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(900)
    say(`note: ${await button.innerText()} ${JSON.stringify(await state())} ${JSON.stringify(await ink(loop.locator('video')))}`); await shot()
    await button.tap(); await sleep(400); say(`note: ${await button.innerText()} ${JSON.stringify(await state())}`); await shot()
    late.letGo(); await sleep(1500); say(`note: when it has come ${await button.innerText()} ${JSON.stringify(await state())}`)
    await button.tap(); await sleep(1500); say(`note: pressed again ${await button.innerText()} ${JSON.stringify(await state())}`); await shot()
  }],
  ['second-tap', 'A link is tapped, its page is slow, and another is tapped', async ({ page, door, say, shot, swipe }) => {
    const pages: Record<string, ReturnType<typeof later>> = { 'slow-piece': later(), 'slow-list-8': later(), 'slow-list-7': later(), 'slow-list-6': later() }
    door.fate = (asked) => (/for the next page/.test(asked) ? pages[asked.match(/\/shop\/([\w-]+)/)?.[1] ?? '']?.comes : undefined)
    await page.goto(door.base + '/shop'); await listens(page); await sleep(800)
    const link = (slug: string) => page.locator(`main a[href="/shop/${slug}"]`).first(), started = await here(page)
    await link('slow-piece').tap(); await sleep(1500); await shot()
    const waits = await here(page); say(`note: ${JSON.stringify(started)} → ${JSON.stringify(waits)}`)
    await swipe(0, -200); await sleep(400); if ((await here(page)).y === waits.y) say('the old page cannot be scrolled while the new one is coming')
    await page.locator('header [data-open="menu"]').tap(); await sleep(500); if (!(await page.locator('#menu').evaluate((d: HTMLDialogElement) => d.open))) say('the menu does not open while a page is coming'); await shot()
    await page.locator('#menu [data-close]').first().tap(); await sleep(600)
    await link('slow-list-8').tap(); await sleep(300)
    pages['slow-piece'].letGo(); await sleep(1500); say(`note: the first has come: ${JSON.stringify(await here(page))}`); await shot()
    pages['slow-list-8'].letGo(); await until(async () => (await here(page)).path !== '/shop', 8000, 100); await sleep(500); say(`note: the second has come: ${JSON.stringify(await here(page))}`); await shot()
    await page.goBack(); await sleep(1000); say(`note: back: ${JSON.stringify(await here(page))}`)
    await link('slow-list-7').tap(); await sleep(700); await link('slow-list-6').tap(); await sleep(300)
    pages['slow-list-6'].letGo(); await until(async () => (await here(page)).path !== '/shop', 8000, 100); await sleep(500); say(`note: the other way round, the second has come: ${JSON.stringify(await here(page))}`)
    pages['slow-list-7'].letGo(); await sleep(1500); say(`note: then the first: ${JSON.stringify(await here(page))}`); await shot()
  }],
  ['way-back', 'A link is tapped, its page is slow, and the visitor goes back, or taps it once more', async ({ page, door, say, shot }) => {
    const piece = later(), article = later()
    door.fate = (asked) => (/slow-list-1 for the next page|slow-list-1\?_rsc.*for the next page/.test(asked) ? piece.comes : /slow-article.*for the next page/.test(asked) ? article.comes : undefined)
    await page.goto(door.base + '/journal'); await listens(page); await sleep(600)
    const link = page.locator('main a[href="/journal/slow-article"]').first(), began = await here(page)
    await link.tap(); await sleep(900); await link.tap(); await sleep(500); await shot()
    article.letGo(); await until(async () => (await here(page)).path !== '/journal', 8000, 100); await sleep(500)
    const arrived = await here(page); say(`note: tapped twice: ${JSON.stringify(began)} → ${JSON.stringify(arrived)}`); await shot()
    const next = page.locator('main a[href="/shop/slow-list-1"]').first(); await next.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(500)
    await next.tap(); await sleep(1200); await shot()
    await page.goBack(); await sleep(900); say(`note: back while the next one is coming: ${JSON.stringify(await here(page))}`); await shot()
    piece.letGo(); await sleep(1500); say(`note: and when that has come: ${JSON.stringify(await here(page))}`); await shot()
  }],
  ['lost-pictures', 'A picture that breaks off, one that is refused and one that never comes', async ({ page, door, say, shot, ink }) => {
    door.fate = (asked) => (/_next\/image.*slow-wide/.test(asked) ? 'cut' : /_next\/image.*slow-hand/.test(asked) ? 500 : /_next\/image.*slow-ring/.test(asked) ? 'never' : undefined)
    await page.goto(door.base + ARTICLE, { waitUntil: 'commit' }); await listens(page); await sleep(800)
    for (const [n, how] of [[0, 'cut off'], [1, 'refused'], [2, 'never there']] as const) {
      const place = page.locator('main .media').nth(n)
      await place.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(700)
      say(`note: ${how}: ${JSON.stringify(await place.boundingBox())} ${JSON.stringify(await ink(place))} broken: ${JSON.stringify(await broken(page))}`); await shot()
    }
  }],
  ['lost-script', 'A script that never comes', async ({ page, door, say, shot, ink }) => {
    const html = await (await fetch(door.base + '/contact')).text(), last = html.match(/<script src="([^"]+)" async/g)?.at(-1)?.match(/src="([^"]+)"/)?.[1] ?? 'none'
    say(`note: ${last}`)
    door.fate = (asked) => (asked === last ? 'never' : undefined)
    await page.goto(door.base + '/contact', { waitUntil: 'commit' }); await page.locator('#enquire-form [name="name"]').waitFor(); await sleep(1500)
    say(`note: the heading ${JSON.stringify(await ink(page.locator('main h1')))}`); await shot()
    await page.locator('header [data-open="menu"]').tap(); await sleep(700); say(`note: Menu leads to ${page.url().slice(-30)}`); await shot()
    await page.locator('#site-menu a[href="/shop"]').first().tap(); await page.waitForURL('**/shop', { waitUntil: 'commit', timeout: 8000 }); await sleep(900); say(`note: a link leads to ${JSON.stringify(await here(page))}`); await shot()
    await page.goto(door.base + '/contact', { waitUntil: 'commit' }); await page.locator('#enquire-form [name="name"]').waitFor()
    await page.locator('#enquire-form [name="name"]').fill('Slow Line'); await page.locator('#enquire-form [name="phone"]').fill('9847000001'); await sleep(2300)
    await page.locator('#enquire-form [type="submit"]').tap(); await page.waitForURL(/[?&]sent=/, { waitUntil: 'commit', timeout: 10000 }); await sleep(900); await shot()
    say(`note: ${(await page.locator('#enquire-form').innerText()).slice(0, 200)}`)
  }],
  ['lost-typefaces', 'The typefaces never come', async ({ page, door, say, shot, ink }) => {
    door.fate = (asked) => (/\.woff2/.test(asked) ? 'never' : undefined)
    for (const path of ['/', ARTICLE]) {
      await page.goto(door.base + path, { waitUntil: 'commit' }); await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0); await sleep(500)
      say(`note: ${path} heading ${JSON.stringify(await ink(page.locator('main h1')))}`); await shot()
    }
  }],
  ['tunnel', 'The line is gone for ten seconds, and comes back', async ({ page, talk, door, say, shot, ink, swipe }) => {
    const late = later()
    door.fate = (asked) => (/_next\/image/.test(asked) ? late.comes : undefined)
    await page.goto(door.base + PIECE, { waitUntil: 'commit' }); await listens(page); await sleep(500); await shot()
    const line = (offline: boolean) => talk.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    await talk.send('Network.enable'); await line(true); const t = Date.now(); await sleep(1500)
    say(`note: gone: broken ${JSON.stringify(await broken(page))} ${JSON.stringify(await ink(page.locator('.gallery [data-zoom]').first()))}`); await shot()
    await swipe(-300); await sleep(700); say(`note: gone, pushed on: broken ${JSON.stringify(await broken(page))}`); await shot()
    late.letGo(); door.fate = () => undefined
    await sleep(10000 - (Date.now() - t)); await line(false)
    const back = Date.now(), all = await until(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.gallery img')].every((i) => i.complete && i.naturalWidth)), 15000, 250)
    say(`note: the line is back: ${all ? `all pictures after ${Date.now() - back} ms` : `after 15 s still broken ${JSON.stringify(await broken(page))}`}`); await shot()
  }],
  ['tunnel-link', 'A link is tapped while the line is gone', async ({ page, talk, door, say, shot }) => {
    door.fate = (asked) => (/slow-article.*for the next page/.test(asked) ? 'never' : undefined)
    await page.goto(door.base + '/journal'); await listens(page); await sleep(600)
    const line = (offline: boolean) => talk.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    await talk.send('Network.enable'); await line(true); await sleep(500)
    await page.locator('main a[href="/journal/slow-article"]').first().tap(); await sleep(2500); say(`note: gone: ${page.url().slice(-40)}`); await shot()
    door.fate = () => undefined; await sleep(5000); await line(false); await sleep(6000); say(`note: back: ${page.url().slice(-40)} ${(await page.locator('body').innerText().catch((e) => String(e))).slice(0, 120)}`); await shot()
  }],
]

export async function slowLine(base: string, admin: { email: string; password: string }) {
  await check('slow-line', 'A slow line: every kind of page as it comes, its pictures and films, the way from page to page, and what never comes', async ({ fail, note }) => {
    fs.mkdirSync(SCREENS, { recursive: true })
    const begun = Date.now(), { takeAway } = await furnish(base, admin)
    try {
      for (const [, path] of KINDS) if (!(await until(async () => (await fetch(base + path)).status === 200, 20000, 500))) return fail(`${path} did not appear`)
      // The smaller copies of the pictures are made when they are first asked for. That is this machine's time and not the line's.
      await Promise.all(KINDS.map(async ([, path]) => { const html = await (await fetch(base + path)).text(); for (const url of new Set([...html.matchAll(/\/_next\/image\?url=[^"\s]+/g)].map((m) => m[0].replaceAll('&amp;', '&')))) await (await fetch(base + url, { headers: { accept: 'image/avif,image/webp,*/*' } })).arrayBuffer() }))
      note(`The entries and their pictures were ready after ${((Date.now() - begun) / 1000).toFixed(0)} s.`)
      const browser = await openChromium(), todo = [...KINDS], trials = [...TRIALS]
      const walk = async () => { for (let k = todo.shift(); k; k = todo.shift()) await comes(browser, base, k, note) }
      const tryAll = async () => { for (let k = trials.shift(); k; k = trials.shift()) {
        const [name, what, run] = k, t = Date.now(), one = await trial(browser, base, (m) => (m.startsWith('note: ') ? note(`${name}: ${m.slice(6)}`) : fail(`${what}: ${m}`)))
        await run(one).catch(async (e: Error) => { fail(`${what}: it stopped, ${e.message.split('\n').slice(0, 4).join(' ').slice(0, 400)}`); await one.shot().catch(() => {}) })
        await one.done(`slow-${name}`); await one.door.close(); note(`${name} took ${((Date.now() - t) / 1000).toFixed(1)} s`)
      } }
      await Promise.all([walk(), walk(), tryAll(), tryAll(), tryAll()])
      note(`All of it took ${((Date.now() - begun) / 1000).toFixed(0)} s.`)
    } finally {
      const { auth } = await workbench(base, admin), sent = await (await fetch(`${base}/api/enquiries?where[name][equals]=Slow%20Line&limit=20&depth=0`, { headers: auth })).json().catch(() => null) as { docs?: { id: number }[] } | null
      for (const { id } of sent?.docs ?? []) await fetch(`${base}/api/enquiries/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
      await takeAway()
    }
  }, 8 * 60_000)
}

/** One page, from the first byte until everything in sight is there. */
async function comes(browser: Browser, base: string, [name, path]: (typeof KINDS)[number], note: (m: string) => void) {
  const { context, page, talk } = await slowPhone(browser), frames: { at: number; data: string }[] = []
  await page.addInitScript(watch)
  talk.on('Page.screencastFrame', (f) => { frames.push({ at: (f.metadata.timestamp ?? 0) * 1000, data: f.data }); void talk.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
  await talk.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: SCREEN.width, maxHeight: SCREEN.height, everyNthFrame: 1 })
  const start = Date.now()
  await page.goto(base + path, { waitUntil: 'commit' })
  const there = () => page.evaluate(() => document.readyState === 'complete' && document.fonts.status === 'loaded' && Boolean(document.querySelector<HTMLElement>('.thread')?.style.transform) && [...document.images].every((i) => { const r = i.getBoundingClientRect(); return !i.getClientRects().length || r.top > innerHeight || r.left > innerWidth || (i.complete && i.naturalWidth > 0) })).catch(() => false)
  const whole = await until(there, 40000, 250), took = Date.now() - start
  while (Date.now() - start < 6200) await sleep(100)
  await sleep(400)
  const told = await page.evaluate(() => ({ ...(window as unknown as { coming: { faults: Record<string, number>; shift: number; shifts: string[]; looks: number; slowest: number } }).coming, origin: performance.timeOrigin, paints: performance.getEntriesByType('paint').map((p) => `${p.name} ${Math.round(p.startTime)}`), files: (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((r) => `${Math.round(r.startTime)}–${Math.round(r.responseEnd)} ${(r.transferSize / 1024).toFixed(1)}K ${r.initiatorType} ${decodeURIComponent(r.name).replace(/^https?:\/\/[^/]+/, '').slice(0, 90)}`), html: (() => { const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming; return `${Math.round(n.responseStart)}–${Math.round(n.responseEnd)} ${(n.transferSize / 1024).toFixed(0)}K, DOM ${Math.round(n.domContentLoadedEventEnd)}, load ${Math.round(n.loadEventEnd)}` })() }))
  await talk.send('Page.stopScreencast')
  note(`${name}: ${whole ? `all there after ${(took / 1000).toFixed(1)} s` : 'NOT all there after 40 s'}; html ${told.html}; ${told.paints.join(', ')}; ${told.looks} looks, the slowest ${told.slowest.toFixed(0)} ms; shift ${told.shift.toFixed(4)}`)
  for (const s of told.shifts) note(`  ${name} shift ${s}`)
  for (const [what, at] of Object.entries(told.faults)) note(`  ${name} ${at} ms: ${what}`)
  for (const f of told.files) note(`  ${name} file ${f}`)
  const at = (ms: number) => frames.filter((f) => f.at <= told.origin + ms).at(-1)
  await board(`slow-${name}`, [1000, 2000, 3000, 3400, 4000, 5000, 6000, 60000].flatMap((ms) => { const f = at(ms); return f ? [Buffer.from(f.data, 'base64')] : [] }))
  await context.close()
}
