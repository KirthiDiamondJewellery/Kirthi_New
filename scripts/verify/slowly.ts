import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import { gzipSync } from 'node:zlib'
import type { Browser, Locator, Page } from '@playwright/test'
import sharp from 'sharp'
import { check, closeWithCheck, openChromium, sleep, until } from './lib'
import { few } from './many'
import { type Fault, script, style, swap } from './planted'
import { workbench } from './templates'

/** A weak line on a train: 400 kilobits a second to the phone and 150 from it, and 400 ms each way. */
const LINE = { offline: false, latency: 800, downloadThroughput: 400_000 / 8, uploadThroughput: 150_000 / 8 }
/** The phone is a quarter as fast as GitHub's machines usually are, on which this work takes USUAL ms. Now and then one of them is five times slower than the others: then it is slowed down less. */
const USUAL = 550, slower = async (browser: Browser) => { const page = await browser.newPage(), took = await page.evaluate(() => { const t = performance.now(); let x = 1; for (let i = 0; i < 1e8; i++) x = (x * 31 + i) | 0; return performance.now() - t + (x ? 0 : 1) }); await page.close(); return { took, rate: Math.min(6, Math.max(1, (4 * USUAL) / took)) } }
const SCREEN = { width: 390, height: 800 }, PHONE = { viewport: SCREEN, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, SCREENS = 'verify-report/screens'
/** How long the first words may take on that line, in ms, and how long everything in sight. They take about 3 and 8 to 13 seconds, the same on every machine within half a second. And how heavy a page may be by then, in kB: they weigh 270 to 540, and 50 more are a second more. */
const WORDS = 5000, ALL = 20_000, HEAVY = 620, UNSEEN = 'words that cannot be seen: '

type Box = { x: number; y: number; width: number; height: number }
/** A picture of the screen as numbers. */
async function pixels(picture: Buffer) { const { data, info } = await sharp(picture).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height, k: info.width / SCREEN.width } }
/** How far the light and the dark are apart at a place of it, from 0 to 255, how much more red there is than blue, and the largest step from one point to the next: a blurred stand-in has none. One plain colour is 0, and a place out of sight -1. */
function inkAt({ data, width, height, k }: Awaited<ReturnType<typeof pixels>>, b: Box) {
  const tones = new Array<number>(256).fill(0), [left, top, right, bottom] = [b.x, b.y, b.x + b.width, b.y + b.height].map((v) => Math.round(v * k))
  let all = 0, red = 0, step = 0
  for (let y = Math.max(0, top); y < Math.min(height, bottom); y++) for (let x = Math.max(0, left), last = -1; x < Math.min(width, right); x++) {
    const i = (y * width + x) * 3, now = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114)
    if (last >= 0) step = Math.max(step, Math.abs(now - last))
    last = now; tones[now]++; red += data[i] - data[i + 2]; all++
  }
  const tone = (part: number) => { let sum = 0; return tones.findIndex((n) => { sum += n; return sum >= all * part }) }
  return all ? { light: tone(0.98) - tone(0.02), red: red / all, step } : { light: -1, red: 0, step: 0 }
}
/** Pictures of the screen beside each other, for the report. */
const board = async (name: string, frames: Buffer[]) => {
  const w = 312, h = 640
  await sharp({ create: { width: frames.length * (w + 10), height: h + 10, channels: 3, background: '#d08000' } }).composite(await Promise.all(frames.map(async (f, i) => ({ input: await sharp(f).resize(w, h, { fit: 'fill' }).toBuffer(), left: i * (w + 10) + 5, top: 5 })))).png().toFile(`${SCREENS}/slow-${name}.png`)
}

type Coming = { faults: Record<string, number>; shift: number; shifts: [size: number, what: string][]; lines: { as: string; from: number; to: number }[]; words: number }
/** Runs in the page from its first moment on. Five times a second it looks at what somebody has before their eyes, and notes what should not be there, each thing once and with its moment. */
const watch = () => {
  const seen: Coming = { faults: {}, shift: 0, shifts: [], lines: [], words: 0 }
  ;(window as unknown as { coming: Coming }).coming = seen
  const say = (what: string) => { seen.faults[what] ??= Math.round(performance.now()) }
  const called = (e: Element | null | undefined) => e ? `${e.tagName.toLowerCase()} “${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('alt') || e.className || '').toString().trim().replace(/\s+/g, ' ').slice(0, 30)}”` : 'nothing'
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[] }[]) if (!e.hadRecentInput) {
      seen.shift += e.value
      const [far] = [...e.sources].sort((a, b) => Math.abs(b.currentRect.top - b.previousRect.top) - Math.abs(a.currentRect.top - a.previousRect.top))
      if (far) seen.shifts.push([e.value, `${called(far.node instanceof Element ? far.node : far.node?.parentElement)} by ${Math.round(far.currentRect.top - far.previousRect.top)} px`])
    }
  }).observe({ type: 'layout-shift', buffered: true })
  setInterval(() => {
    if (!document.body || !performance.getEntriesByType('paint').length) return
    if (getComputedStyle(document.body).marginTop === '8px') say('the page is shown without its styles')
    const bar = document.querySelector('.bar.top')?.getBoundingClientRect().bottom ?? 0, dock = document.querySelector('.dock'), foot = dock?.getClientRects().length ? dock.getBoundingClientRect().top : innerHeight
    for (const p of document.querySelectorAll<HTMLImageElement | HTMLVideoElement>('main img, main video')) {
      const box = p.closest('.media') ?? p, r = box.getBoundingClientRect(), img = p instanceof HTMLImageElement ? p : null, ground = getComputedStyle(box)
      if (!box.getClientRects().length) continue
      if (r.height < 24 || r.width < 24) say(`the place of ${called(p)} is ${Math.round(r.width)} × ${Math.round(r.height)} px`)
      if (img?.complete && !img.naturalWidth && img.currentSrc && r.bottom > 0 && r.top < innerHeight && Number(getComputedStyle(img).opacity) > 0) say(`the browser shows its sign for a broken picture in the place of ${called(p)}`)
      if (!(img?.complete && img.naturalWidth) && ground.backgroundImage === 'none' && /, 0\)$/.test(ground.backgroundColor)) say(`nothing marks the place of ${called(p)} until it has come`)
    }
    if (!document.querySelector('dialog[open]')) for (const e of document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"]')) {
      const r = e.getClientRects()[0]
      if (!r || r.width < 2 || r.height < 2 || getComputedStyle(e).visibility !== 'visible') continue
      const x = r.left + r.width / 2, y = r.top + r.height / 2, framed = e.closest('.bar, .dock')
      if (x < 0 || x > innerWidth || y < (framed ? 0 : bar) || y > (framed ? innerHeight : foot)) continue
      const top = document.elementFromPoint(x, y)
      if (top && !e.contains(top) && !top.contains(e)) say(`${called(e)} lies under ${called(top)}`)
    }
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange(), lines: [number, number, number, number, string][] = []
    for (let n = texts.nextNode(); n; n = texts.nextNode()) {
      const holder = n.parentElement
      if (!n.textContent?.trim() || !holder || holder.closest('script, style, noscript, select, textarea, [aria-hidden="true"], dialog, .vh, .skip')) continue
      range.selectNodeContents(n)
      const r = range.getBoundingClientRect()
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue
      let light = 1
      for (let b: Element | null = holder; b; b = b.parentElement) { const s = getComputedStyle(b); light *= Number(s.opacity); if (s.visibility !== 'visible') light = 0 }
      if (light < 0.5) { say(`words that cannot be seen: ${called(holder)}`); continue }
      // What the picture of the screen must show here, if nothing lies over it.
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (lines.length < 24 && r.top >= 0 && r.bottom <= innerHeight && top && (top.contains(holder) || holder.contains(top))) lines.push([Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), called(holder)])
    }
    const as = JSON.stringify(lines), now = Math.round(performance.now()), last = seen.lines.at(-1)
    if (lines.length) seen.words ||= Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? now)
    if (last?.as === as) last.to = now; else seen.lines.push({ as, from: now, to: now })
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
    const [ring, hand, drawing, wide, bench, still] = await Promise.all([['slow-ring', 205, 1600, 2000, 'A ring, seen from above', 'The ring'], ['slow-hand', 28, 1600, 2000, 'The ring on a hand', 'On the hand'], ['slow-drawing', 60, 1600, 2000, 'The drawing of the ring', 'The drawing'], ['slow-wide', 190, 2100, 1400, 'A chain, laid out', 'The chain'], ['slow-bench', 340, 1400, 2100, 'A bench with tools', 'The bench'], ['slow-still', 220, 1920, 1080, 'The bench in the film', undefined]].map(async ([name, hue, w, h, alt, caption]) => { const id = await upload(`${name}.jpg`, hue as number, { alt, caption }, w as number, h as number); made.push(['media', id]); return id }))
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
      stones: [{ type: 'Diamond', origin: 'natural', shape: 'Round brilliant', carat: 1.01, colour: 'F', clarity: 'VS1', cut: 'Excellent', count: 1, setting: 'Four-claw' }], certificateLab: 'GIA', certificateNumber: '0000000000', availability: 'made-to-order', leadTime: '2 weeks', care: 'Clean with a soft brush.', price: 350000, priceAgain: 350000, relatedPieces: others.slice(0, 2), _status: 'published',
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
const PIECE = '/shop/slow-piece', ARTICLE = '/journal/slow-article', STORY = '/brides/slow-story'

/** One page on the slow line, from the first byte until everything in sight is there. */
async function comes(browser: Browser, rate: number, base: string, path: string, say: (m: string) => void, name?: string) {
  const context = await browser.newContext(PHONE), page = await context.newPage(), talk = await context.newCDPSession(page), frames: { at: number; picture: Buffer }[] = []
  await talk.send('Network.enable'); await talk.send('Network.emulateNetworkConditions', LINE); await talk.send('Emulation.setCPUThrottlingRate', { rate })
  await page.addInitScript(watch)
  talk.on('Page.screencastFrame', (f) => { frames.push({ at: (f.metadata.timestamp ?? 0) * 1000, picture: Buffer.from(f.data, 'base64') }); void talk.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
  await talk.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: SCREEN.width, maxHeight: SCREEN.height, everyNthFrame: 1 })
  // What goes over the line: a photograph that nobody sees, one that is fetched in two sizes, or a film that nobody has asked for costs somebody on a train as much as the one they wait for.
  const pictures = new Set<string>(), films = new Set<string>(), refused: string[] = [], made: string[] = [], asked = new Map<string, number>(), nameOf = (url: string) => decodeURIComponent(url).replace(/^.*(?:url=|\/\/[^/]+)/, '')
  let weight = 0
  page.on('request', (r) => { asked.set(r.url(), (asked.get(r.url()) ?? 0) + 1); if (new URL(r.url()).pathname === path && r.headers().rsc && !r.headers()['next-router-prefetch']) asked.set(path, 2); if (r.url().includes('/_next/image')) pictures.add(r.url()); if (/\.(webm|mp4|mov)$/.test(r.url())) films.add(nameOf(r.url())) })
  page.on('response', (r) => { if (r.request().resourceType() !== 'image') return; if (r.status() >= 400) refused.push(`${nameOf(r.url())} is answered ${r.status()}`); else if (r.headers()['x-nextjs-cache'] === 'MISS') made.push(nameOf(r.url())) })
  talk.on('Network.loadingFinished', (f) => { weight += f.encodedDataLength })
  const begun = Date.now()
  await page.goto(base + path, { waitUntil: 'commit' })
  const there = () => page.evaluate(() => document.readyState === 'complete' && document.fonts.status === 'loaded' && Boolean(document.querySelector<HTMLElement>('.thread')?.style.transform) && [...document.images].every((i) => { const r = i.getBoundingClientRect(); return !i.getClientRects().length || r.top > innerHeight || r.left > innerWidth || i.complete })).catch(() => false)
  if (!(await until(there, ALL, 200))) say(`${path}: ${ALL / 1000} s after the tap something in sight has still not come`)
  const took = Date.now() - begun, heavy = weight
  await sleep(450)
  // As long as a picture is on its way the browser does not say which of its sizes it has chosen. Then each of them may be the one.
  const used = new Set(await page.evaluate(() => [...[...document.images].flatMap((i) => (i.currentSrc ? [i.currentSrc] : [i, ...(i.closest('picture')?.querySelectorAll('source') ?? [])].flatMap((e) => [e.src, ...e.srcset.split(', ').map((one) => one.trim().split(' ')[0])]).filter(Boolean).map((u) => new URL(u, location.href).href))), ...[...document.querySelectorAll('video')].map((v) => v.poster)])), idle = [...pictures].filter((url) => !used.has(url)).map(nameOf), hidden = (await arrived(page)).unseen
  if (idle.length) say(`${path}: pictures are fetched that no place on the page shows: ${few(idle)}`)
  const twice = [...asked].filter(([, n]) => n > 1).map(([url]) => nameOf(url))
  if (twice.length) say(`${path}: asked for twice: ${few(twice)}`)
  if (heavy > HEAVY * 1024) say(`${path} weighs ${Math.round(heavy / 1024)} kB until everything in sight is there, and ${HEAVY} are allowed`)
  if (films.size) say(`${path}: a film is fetched before anybody has asked for it: ${few([...films])}`)
  if (refused.length) say(`${path}: a picture is refused: ${few(refused)}`)
  if (hidden) say(`${path}: pictures have come and cannot be seen: ${hidden}`)
  const { origin, faults, shift, shifts, lines, words } = await page.evaluate(() => ({ ...(window as unknown as { coming: Coming }).coming, origin: performance.timeOrigin })), shown = (ms: number) => frames.filter((f) => f.at <= origin + ms).at(-1)?.picture
  await context.close()
  const told = Object.entries(faults).filter(([what]) => !what.startsWith(UNSEEN)), unseen = Object.entries(faults).filter(([what]) => what.startsWith(UNSEEN))
  if (unseen.length) told.push([UNSEEN + few(unseen.map(([what]) => what.slice(UNSEEN.length))), unseen[0][1]])
  for (const [what, at] of told) say(`${path}, ${(at / 1000).toFixed(1)} s after the tap: ${what}`)
  if (shift > 0.1) say(`${path} jumps while it comes, by ${shift.toFixed(2)}, and 0.1 is allowed. Most of all ${shifts.sort(([a], [b]) => b - a).slice(0, 2).map(([, what]) => what).join(' and ')}`)
  if (words > WORDS) say(`${path}: the first words come only after ${(words / 1000).toFixed(1)} s`)
  // Words may have their place and still not be drawn, while their typeface is coming. So the pictures of the screen are asked too.
  for (const { as, from, to } of lines) {
    const picture = to - from >= 400 && shown(to), px = picture && (await pixels(picture))
    const blank = px ? (JSON.parse(as) as [number, number, number, number, string][]).filter(([x, y, width, height]) => inkAt(px, { x, y, width, height }).light < 30).map(([, , , , what]) => what) : []
    if (blank.length) say(`${path}, ${(from / 1000).toFixed(1)} s after the tap: words are there and not drawn: ${few(blank)}`)
  }
  if (name) await board(name, [1000, 3000, 4000, 5000, 6000, 60_000].flatMap((ms) => shown(ms) ?? []))
  return { words, took, shift, heavy, made }
}

/** Of the pictures in sight, those that have not come, and those that have come and cannot be seen, because something keeps them pale. */
const arrived = (page: Page) => page.evaluate(() => {
  const all = [...document.querySelectorAll<HTMLImageElement>('main img')].filter((i) => { const r = i.getBoundingClientRect(); return i.getClientRects().length && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth })
  const light = (i: Element) => { let of = 1; for (let b: Element | null = i; b; b = b.parentElement) { const s = getComputedStyle(b); of *= s.visibility === 'visible' ? Number(s.opacity) : 0 } return of }
  const [missing, unseen] = [all.filter((i) => !i.complete || !i.naturalWidth), all.filter((i) => i.complete && i.naturalWidth && light(i) < 0.9)].map((some) => some.map((i) => i.alt).join(', '))
  return { count: all.length, missing, unseen }
})
/** Whoever has come by a tap sees the pictures of the page like whoever has opened its address. */
const shows = async (page: Page, where: string, say: (m: string) => void) => { let is = await arrived(page); if (!(await soon(async () => { is = await arrived(page); return is.count && !is.missing && !is.unseen }, 8000))) say(`${where}, reached by a tap, ${is.missing ? `waits for its picture: ${is.missing}` : is.unseen ? `has a picture that has come and cannot be seen: ${is.unseen}` : 'shows no picture'}`) }

/**
 * A page whose words and pictures are there before its script is. Somebody may have gone down it by then, and have a finger over it: when the script comes,
 * nothing may move, not even far below what is seen first. Then it is gone through to its end. Every picture comes, and the page stays as long as it was.
 */
async function wakes(browser: Browser, base: string, path: string, say: (m: string) => void) {
  const context = await browser.newContext(PHONE), page = await context.newPage(), at = await door(base), script = later()
  at.fate = (asked) => (/\.js(\?|$)/.test(asked) ? script.comes : undefined)
  try {
    await page.goto(at.base + path, { waitUntil: 'commit' })
    if (!(await until(() => page.evaluate(() => document.readyState !== 'loading' && document.fonts.size > 0 && document.fonts.status === 'loaded' && Boolean(document.querySelector('footer'))).catch(() => false), 15000, 100))) return say(`${path}: without its script the page does not come`)
    await sleep(300)
    await page.evaluate(() => { (window as unknown as { places: [Element, number][] }).places = [...document.querySelectorAll('main *, footer *')].filter((e) => e.getClientRects().length).map((e) => [e, e.getBoundingClientRect().top + scrollY]) })
    script.letGo(); await listens(page); await sleep(700)
    const moved = await page.evaluate(() => (window as unknown as { places: [Element, number][] }).places.filter(([e, was]) => e.isConnected && e.getClientRects().length && Math.abs(e.getBoundingClientRect().top + scrollY - was) > 2).map(([e, was]) => `${e.tagName.toLowerCase()} “${(e.textContent || e.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 30)}” moves by ${Math.round(e.getBoundingClientRect().top + scrollY - was)} px`))
    if (moved.length) say(`${path}: when the script comes, ${moved[0]}, and ${moved.length - 1} more with it`)
    const long = await page.evaluate(async () => { const is: number[] = []; for (let y = 0; ; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); is.push(document.documentElement.scrollHeight); if (y >= document.documentElement.scrollHeight) { await new Promise((r) => setTimeout(r, 600)); is.push(document.documentElement.scrollHeight) } if (y >= document.documentElement.scrollHeight) return [Math.min(...is), Math.max(...is)] } })
    if (long[1] - long[0] > 2) say(`${path} is once ${long[0]} and once ${long[1]} px long while somebody goes through it, so it jumps at its end`)
    let never = ''
    if (!(await until(async () => !(never = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('main img')].filter((i) => i.getClientRects().length && !(i.complete && i.naturalWidth)).map((i) => i.alt).join(', '))), 15000, 200))) say(`${path}: somebody has gone through the page, and these pictures do not come: ${never}`)
  } finally { await context.close(); at.close() }
}

/** What becomes of something a page asks for: it waits, never comes, breaks off after a third of it, or is refused. */
type Fate = Promise<unknown> | 'never' | 'cut' | 500 | undefined
/** Something that is let go later. */
const later = () => { let letGo = () => {}; const comes = new Promise<void>((r) => { letGo = r }); return { comes, letGo } }

/** The site behind a door of its own, which keeps back what it is told to, and puts faults into its answers. The browser is not asked to keep anything back: as soon as it is, it forgets what it has already loaded. */
async function door(origin: string, faults: Fault[] = []) {
  const { host, hostname, port } = new URL(origin), stale = new Set<string>()
  const is = { base: '', stale, fate: (_asked: string): Fate => undefined, cut: () => server.closeAllConnections(), close: () => { server.closeAllConnections(); server.close() } }
  const server = http.createServer(async (req, res) => {
    const asked = decodeURIComponent(req.url ?? '/') + (req.headers.rsc ? ' for the next page' : ''), fate = is.fate(asked), wrong = faults.filter((f) => (typeof f.at === 'string' ? f.at === req.url : f.at.test(req.url ?? '')))
    res.on('error', () => {})
    if (fate === 'never') return
    if (fate === 500) return void res.writeHead(500).end()
    await fate
    const ask = http.request({ hostname, port, path: req.url, method: req.method, headers: { ...req.headers, host, ...(wrong.length && { 'accept-encoding': 'identity' }) } }, (r) => {
      if (fate !== 'cut' && !wrong.length) { res.writeHead(r.statusCode ?? 502, r.headers); return void r.pipe(res) }
      const parts: Buffer[] = []
      r.on('data', (d) => parts.push(d)).on('end', () => {
        const a = { status: r.statusCode ?? 502, headers: { ...r.headers }, body: Buffer.concat(parts) }
        if (fate === 'cut') { res.writeHead(a.status, a.headers); return void res.write(a.body.subarray(0, a.body.length / 3), () => setTimeout(() => res.destroy(), 100)) }
        for (const f of wrong) try { f.change(a, '', req.method ?? '') } catch (e) { stale.add(`${f.what}: ${(e as Error).message}`) }
        const body = gzipSync(a.body)
        delete a.headers['transfer-encoding']
        res.writeHead(a.status, { ...a.headers, 'content-encoding': 'gzip', 'content-length': body.length }).end(body)
      })
    })
    ask.on('error', () => res.destroy())
    req.pipe(ask)
  })
  await new Promise<void>((ready) => server.listen(0, ready))
  is.base = `http://localhost:${(server.address() as { port: number }).port}`
  return closeWithCheck(is)
}

/** Does it as soon as the first words stand on the screen. */
const onceSeen = (code: string) => script(`new PerformanceObserver((l,o)=>{o.disconnect();${code}}).observe({type:'paint',buffered:true})`)
/** What the look at a page as it comes must notice, each put into a page on its way. */
const FAULTS: Fault[] = [
  { what: 'a page that is shown before its styles have come', at: '/', says: /^\/, .*the page is shown without its styles/, change: swap(/<link rel="stylesheet"[^>]*>/, '') },
  { what: 'a place for a picture that has no height', at: PIECE, says: /^\/shop\/slow-piece, .*the place of img “A ring, seen from above” is \d+ × 0 px/, change: style('.media{aspect-ratio:auto!important}') },
  { what: 'a place for a picture that nothing marks', at: '/shop', says: /^\/shop, .*nothing marks the place of img/, change: style('.media{background:none!important}') },
  { what: 'a broken picture', at: '/shop', says: /^\/shop, .*the browser shows its sign for a broken picture/, change: swap(/(<main[\s\S]*?<img [^>]*?)srcset="[^"]*"/i, '$1srcset="/gone.webp 640w"') },
  { what: 'something that lies over the page and takes every tap', at: ARTICLE, says: /^\/journal\/slow-article, .*lies under div/, change: onceSeen('const d=document.createElement("div");d.style="position:fixed;inset:0;z-index:99";document.body.append(d);setTimeout(()=>d.remove(),1500)') },
  { what: 'words that fade in only after a while', at: '/brides/slow-story', says: /^\/brides\/slow-story, .*words that cannot be seen: h1/, change: style('h1{opacity:0;animation:late 0s 6s forwards}@keyframes late{to{opacity:1}}') },
  { what: 'words that wait for their typeface', at: '/slow-page', says: /^\/slow-page, .*words are there and not drawn/, change: swap(/(<link rel="stylesheet" href="[^"]*\.css)/, '$1?waits') },
  { what: 'words that wait for their typeface', at: /\.css\?waits/, says: /./, change: swap(/font-display:\s*swap/g, 'font-display:block') },
  { what: 'something that comes late and pushes the page down', at: '/contact', says: /^\/contact jumps while it comes, by 0\.\d\d/, change: onceSeen('setTimeout(()=>{const d=document.createElement("div");d.style.height="300px";document.body.prepend(d)},500)') },
  { what: 'a film that is fetched unasked', at: '/brides/slow-story', says: /^\/brides\/slow-story: a film is fetched before anybody has asked for it/, change: swap(/preload="none"/g, 'preload="auto"') },
  { what: 'a picture that is fetched and shown nowhere', at: '/contact', says: /^\/contact: pictures are fetched that no place on the page shows/, change: swap('</head>', '<link rel="preload" as="image" href="/_next/image?url=%2Flogo.png&amp;w=1920&amp;q=75"></head>') },
  { what: 'a page that is fetched once more as soon as it is there', at: '/', says: /^\/: asked for twice: \//, change: onceSeen('setTimeout(()=>{fetch("/",{cache:"no-store"})},300)') },
  { what: 'a page that is too heavy', at: '/journal', says: /^\/journal weighs \d+ kB/, change: swap('</head>', `<!--${randomBytes(330_000).toString('base64')}--></head>`) },
  { what: 'pictures that stay pale', at: '/slow-page', says: /^\/slow-page: pictures have come and cannot be seen/, change: style('.media img{opacity:0}') },
  { what: 'something that grows when the script comes', at: STORY, says: /^\/brides\/slow-story: when the script comes, .* moves by/, change: style('html[data-ready] h1{padding-bottom:60px}') },
  { what: 'a page that grows shorter at its end', at: STORY, says: /^\/brides\/slow-story is once \d+ and once \d+ px long/, change: style('[data-own-button] .dock{display:none!important}') },
  { what: 'a script in the head that keeps the page back', at: '/journal', says: /^\/journal: the first words come only after/, change: swap('<head>', '<head><script>for(const t=Date.now();Date.now()-t<5000;);</script>') },
]

type Trial = Awaited<ReturnType<typeof trial>>
/** A phone at a door. What comes late comes late because the door keeps it back, so nothing here depends on how fast the machine is. */
async function trial(browser: Browser, origin: string, say: (m: string) => void, note: (m: string) => void) {
  const context = await browser.newContext(PHONE), page = await context.newPage(), talk = await context.newCDPSession(page), at = await door(origin), frames: Buffer[] = []
  const grab = async () => Buffer.from((await talk.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
  const ink = async (what: Locator | Box) => inkAt(await pixels(await grab()), 'x' in what ? what : (await what.boundingBox()) ?? { x: -9, y: -9, width: 1, height: 1 })
  const line = (offline: boolean) => talk.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: { x: number; y: number }[]) => talk.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  await talk.send('Network.enable')
  return {
    page, say, note, door: at,
    shot: async () => { frames.push(await grab()) },
    ink,
    /** Is there something to be seen, or is it as good as one colour? It has a moment to be drawn, on a slow machine too. */
    empty: async (what: Locator | Box, least = 60) => !(await until(async () => (await ink(what)).light >= least, 2000, 200)),
    /** A finger is laid on the middle of the screen, or beside it, and pushes as fast as a hand does. */
    push: async (dx: number, dy = 0) => {
      const from = { x: 195 - dx / 2, y: 330 - dy / 2 }
      await touch('touchStart', from)
      for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: from.x + (dx * i) / 8, y: from.y + (dy * i) / 8 }); await sleep(16) }
      await touch('touchEnd'); await sleep(700)
    },
    /** The line is gone: nothing new gets through, and what was on its way is lost. */
    gone: async () => { await line(true); at.cut() },
    back: () => line(false),
    done: async (name: string) => { if (frames.length) await board(name, frames); await context.close(); at.close() },
  }
}

/** The page listens: its script has come. */
const listens = (page: Page) => page.waitForFunction(() => Boolean(document.querySelector<HTMLElement>('.thread')?.style.transform), null, { timeout: 20000 })
const open = async (page: Page, url: string) => { await page.goto(url, { waitUntil: 'commit' }); await listens(page); await sleep(500) }
/** Something that somebody does by tapping has a moment to happen, on a slow machine too. */
const soon = (is: () => Promise<unknown>, ms = 4000) => until(async () => Boolean(await is()), ms, 100)
/** Pictures in sight that show the browser's sign for a broken one. */
const broken = (page: Page) => page.evaluate(() => [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return i.complete && !i.naturalWidth && i.currentSrc && i.getClientRects().length && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && Number(getComputedStyle(i).opacity) > 0 && getComputedStyle(i).visibility === 'visible' }).map((i) => i.alt || 'the logo').join(', '))
const here = (page: Page) => page.evaluate(() => ({ path: location.pathname, title: document.querySelector('main h1')?.textContent ?? '', steps: history.length, y: Math.round(scrollY) }))
const inView = (page: Page) => page.evaluate(() => { const v = document.getElementById('viewer') as HTMLDialogElement, img = v.querySelector<HTMLElement>('.viewer-img')!; return { open: v.open, file: decodeURIComponent(img.style.backgroundImage), count: v.querySelector('.viewer-count')!.textContent, words: v.querySelector('.viewer-caption')!.textContent } })
const middle = async (what: Locator) => { await what.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(700) }
const has = (img: Locator) => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)

const TRIALS: [name: string, what: string, run: (t: Trial) => Promise<void>][] = [
  ['gallery', 'The next picture of a gallery, pushed into sight before it has come', async ({ page, door, say, shot, empty, push }) => {
    const late = later(), second = page.locator('.gallery [data-zoom]').nth(1), count = page.locator('.gallery [data-count]')
    door.fate = (asked) => (/_next\/image.*slow-(hand|drawing)/.test(asked) ? late.comes : undefined)
    await open(page, door.base + PIECE); await shot()
    await push(-270)
    let was = NaN; const rests = async () => { const last = was; was = Math.round((await second.boundingBox())!.x); return was === last && was >= 0 && was < 60 }
    if (!(await until(rests, 6000, 150))) return say('a push of the finger does not bring it into sight')
    if (!(await soon(async () => (await count.textContent()) === '2'))) say(`it is in sight, and the words beneath it say that number ${await count.textContent()} is`)
    const state = async () => JSON.stringify([await second.boundingBox(), await count.textContent()]), before = await state(), bare = await empty(second, 25); await shot()
    if (bare) say('its place is empty')
    late.letGo()
    if (!(await until(() => has(second.locator('img')), 8000, 100))) say('it does not come any more')
    await sleep(300); await shot()
    if ((await state()) !== before) say('when it comes, it does not stay where it is')
  }],
  ['viewer', 'The viewer, opened and turned on before the fine pictures have come', async ({ page, door, say, shot, empty }) => {
    const fine: Record<string, ReturnType<typeof later>> = { ring: later(), hand: later(), drawing: later() }
    door.fate = (asked) => (/w=1920/.test(asked) ? fine[asked.match(/slow-(\w+)/)?.[1] ?? '']?.comes : undefined)
    await open(page, door.base + PIECE)
    if (!(await until(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.gallery img')].every((i) => i.complete && i.naturalWidth)), 8000, 100))) say('the pictures of the gallery do not come')
    const wants = async (when: string, name: string, count: string, words: string, isFine: boolean) => { let v = await inView(page); if (!(await soon(async () => { v = await inView(page); return v.open && v.file.includes(`slow-${name}`) && v.count === count && v.words === words && v.file.includes('w=1920') === isFine }))) say(`${when} it ${v.open ? `shows ${v.file.includes('w=1920') ? 'the fine' : 'the first'} picture ${v.file.match(/slow-\w+/)?.[0] ?? 'of nothing'} with “${v.words}” and “${v.count}”` : 'is shut'}, and not ${isFine ? 'the fine' : 'the first'} picture slow-${name} with “${words}” and “${count}”`); await shot() }
    const come = async (name: string) => { fine[name].letGo(); await soon(() => page.evaluate((n) => performance.getEntriesByType('resource').some((e) => e.name.includes('w=1920') && e.name.includes(n)), `slow-${name}`), 8000); await sleep(400) }
    await page.locator('.gallery [data-zoom]').first().tap(); await sleep(400)
    await wants('Opened before the fine picture has come,', 'ring', '1 of 3', 'The ring', false)
    await page.locator('#viewer [data-turn="1"]').tap(); await sleep(300)
    await wants('Turned on before the first fine picture has come,', 'hand', '2 of 3', 'On the hand', false)
    await come('ring'); await wants('When the first fine picture comes after the viewer has been turned on,', 'hand', '2 of 3', 'On the hand', false)
    await come('hand'); await wants('When its own fine picture has come,', 'hand', '2 of 3', 'On the hand', true)
    await page.locator('#viewer [data-turn="1"]').tap(); await sleep(300)
    await wants('Turned on once more,', 'drawing', '3 of 3', 'The drawing', false)
    await page.locator('#viewer [data-close]').tap(); await soon(async () => !(await inView(page)).open)
    await come('drawing'); if ((await inView(page)).open) say('closed before the fine picture has come, it opens by itself when that comes')
    await shot(); if (!(await soon(async () => (await page.locator('.gallery [data-count]').textContent()) === '3'))) return say('closed at the third picture, it leaves the page at another')
    await page.locator('.gallery [data-zoom]').nth(2).tap(); await sleep(600)
    await wants('Opened again,', 'drawing', '3 of 3', 'The drawing', true)
    if (await empty(page.locator('.viewer-stage'))) say('opened again, it is empty')
  }],
  ['viewer-empty', 'The viewer, opened when nothing of the picture has come', async ({ page, door, say, shot, ink, empty }) => {
    const late = later(), stage = page.locator('.viewer-stage')
    door.fate = (asked) => (/_next\/image.*slow-ring/.test(asked) ? late.comes : undefined)
    await open(page, door.base + PIECE); await shot()
    await page.locator('.gallery [data-zoom]').first().tap(); await sleep(700); await shot()
    if (await empty(stage)) say('it is dark and empty, although the page behind it has a stand-in')
    late.letGo()
    if (!(await until(async () => (await ink(stage)).step > 40, 8000, 200))) say('the picture never comes into it'); await shot()
  }],
  ['compare', 'A comparison of which one side has come', async ({ page, door, say, shot, ink, empty }) => {
    const late = later(), both = page.locator('.compare').first(), slide = both.locator('input')
    door.fate = (asked) => (/_next\/image.*slow-drawing/.test(asked) ? late.comes : undefined)
    await open(page, door.base + '/slow-page'); await middle(both)
    if (!(await until(() => has(both.locator('img').first()), 8000, 100))) say('the side that is not kept back does not come')
    const b = (await both.boundingBox())!, side = (from: number, to: number) => ({ x: b.x + b.width * from, y: b.y + 8, width: b.width * (to - from), height: b.height - 16 })
    // The drawing is yellow, and the finished ring blue.
    await shot(); if (await empty(side(0.05, 0.4), 25)) say('the side that has not come is empty'); if (!(await soon(async () => (await ink(side(0.6, 0.95))).red <= 0))) say('the finished piece is not on its side')
    await page.touchscreen.tap(b.x + b.width * 0.9, b.y + b.height / 2); const moved = await soon(async () => Number(await slide.inputValue()) >= 80); await sleep(200); await shot()
    if (!moved) say('the line between the two cannot be moved while one side is coming')
    late.letGo()
    if (!(await until(async () => { const s = await ink(side(0.05, 0.8)); return s.red > 5 && s.light > 60 }, 8000, 200))) say('the late side does not come into its place'); await shot()
  }],
  ['film', 'A film, before anything of it has come', async ({ page, door, say, shot, empty, push }) => {
    const late = later(), film = page.locator('.gallery video')
    door.fate = (asked) => (/\.webm/.test(asked) ? late.comes : undefined)
    await open(page, door.base + '/shop'); await open(page, door.base + PIECE)
    for (let i = 0; i < 3; i++) await push(-270)
    let at = await film.boundingBox(); await soon(async () => { at = await film.boundingBox(); return at && at.x >= 0 && at.x + at.width <= SCREEN.width }); await shot()
    if (!at || at.x < 0 || at.x + at.width > SCREEN.width) return say('three pushes of the finger do not bring it into sight')
    if (await empty(film)) say('its still picture is not shown')
    // Its button is the browser's own. Should it lie elsewhere one day, the film is asked for without it.
    await page.touchscreen.tap(at.x + 24, at.y + at.height - 48); await sleep(300)
    await film.evaluate((v: HTMLVideoElement) => { if (v.paused) void v.play().catch(() => {}) }); await sleep(600); await shot()
    if (await empty(film)) say('as soon as it is asked for, its still picture is gone, and there is nothing yet')
    await page.goBack(); const back = await soon(async () => (await here(page)).path === '/shop', 8000); await sleep(500); await shot()
    if (!back) say('the way back does not lead back while the film is coming')
    late.letGo()
  }],
  ['loop', 'A film that goes round, before anything of it has come', async ({ page, door, say, shot, empty }) => {
    const late = later(), loop = page.locator('.loop').first(), button = loop.locator('button'), video = loop.locator('video'), still = () => video.evaluate((v: HTMLVideoElement) => v.paused), says = async () => (await button.innerText()).split(/[\n:]/)[0]
    door.fate = (asked) => (/\.webm/.test(asked) ? late.comes : undefined)
    await open(page, door.base + '/slow-page'); await middle(loop); await shot()
    if (await empty(video)) say('its still picture is not shown')
    await button.tap(); if (!(await soon(async () => (await still()) && (await says()) === 'Play the film'))) say(`stopped before it has come, its button says “${await says()}”`); await shot()
    late.letGo(); await sleep(1200); if (!(await still())) say('stopped before it has come, it begins all the same when it comes')
    await button.tap(); if (!(await soon(async () => !(await still()) && (await says()) === 'Pause the film', 6000))) say(`started again when it has come, it stands still, and its button says “${await says()}”`); await shot()
  }],
  ['second-tap', 'A link is tapped, its page is slow, and another is tapped', async ({ page, door, say, shot, empty, push }) => {
    const pages: Record<string, ReturnType<typeof later>> = { 'slow-piece': later(), 'slow-list-8': later(), 'slow-list-7': later(), 'slow-list-6': later() }
    door.fate = (asked) => (/for the next page/.test(asked) ? pages[asked.match(/\/shop\/([\w-]+)/)?.[1] ?? '']?.comes : undefined)
    await open(page, door.base + '/shop')
    const link = (slug: string) => page.locator(`main a[href="/shop/${slug}"]`).first(), arrives = (title: string) => until(async () => (await here(page)).title === title, 8000, 100)
    await link('slow-piece').tap(); await sleep(1200); await shot()
    const waits = await here(page); if (waits.title !== 'The Boutique' || (await empty({ x: 0, y: 70, width: 390, height: 500 }))) say(`the old page is gone before the new one is there. Its heading: “${waits.title}”`)
    await push(0, -160); if (!(await soon(async () => (await here(page)).y >= waits.y + 60))) say('the old page cannot be pushed on while the new one is coming')
    const menu = page.locator('#menu'), stands = () => menu.evaluate((d: HTMLDialogElement) => d.open)
    // “Close” stands where “Menu” was, and the site takes a second tap there within half a second for the same one.
    await page.locator('header [data-open="menu"]').tap(); const opens = await soon(stands); await sleep(700); await shot()
    if (opens) { await menu.locator('[data-close]').first().tap(); await soon(async () => !(await stands())); await sleep(300) } else say('the menu does not open while a page is coming')
    await link('slow-list-8').tap(); await sleep(300)
    const stood = await here(page); pages['slow-piece'].letGo(); await sleep(1200); await shot()
    if ((await here(page)).title !== 'The Boutique') say(`the page of the first link comes after all: “${(await here(page)).title}”`)
    pages['slow-list-8'].letGo(); if (!(await arrives('Slow list piece 8'))) say(`the page of the second link does not come: ${JSON.stringify(await here(page))}`); else await shows(page, 'the page of the second link', say); await sleep(300); await shot()
    // It has to stay there too, so it is asked only after a moment.
    await page.goBack(); await arrives('The Boutique'); await sleep(900); if (!(await soon(async () => Math.abs((await here(page)).y - stood.y) <= 60))) say(`the way back leads to another place on the page: ${(await here(page)).y} px, and it was ${stood.y}`)
    // And the other way round: the page that is wanted comes first, the other one after it.
    await link('slow-list-7').tap(); await sleep(700); await link('slow-list-6').tap(); await sleep(300)
    pages['slow-list-6'].letGo(); if (!(await arrives('Slow list piece 6'))) say(`the second of two links does not lead on: ${JSON.stringify(await here(page))}`)
    pages['slow-list-7'].letGo(); await sleep(1200); await shot(); if ((await here(page)).title !== 'Slow list piece 6') say('the page of the first link takes the place of the second')
  }],
  ['way-back', 'A link is tapped twice, and another before the way back', async ({ page, door, say, shot }) => {
    const piece = later(), article = later()
    door.fate = (asked) => (/slow-list-1\b.*for the next page/.test(asked) ? piece.comes : /slow-article.*for the next page/.test(asked) ? article.comes : undefined)
    await open(page, door.base + '/journal')
    const link = page.locator('main a[href="/journal/slow-article"]').first(), began = await here(page), arrives = (path: string) => until(async () => (await here(page)).path === path, 8000, 100)
    await link.tap(); await sleep(900); await link.tap(); await sleep(400); await shot()
    article.letGo(); if (!(await arrives(ARTICLE))) return say('tapped twice, a link does not lead on'); await shows(page, 'the article', say); await sleep(400); await shot()
    if ((await here(page)).steps !== began.steps + 1) say(`tapped twice, a link makes ${(await here(page)).steps - began.steps} steps, so the way back seems to do nothing`)
    const next = page.locator('main a[href="/shop/slow-list-1"]').first(); await middle(next)
    await next.tap(); await sleep(900); await shot()
    await page.goBack(); if (!(await arrives('/journal'))) say('the way back does nothing while a page is coming'); await sleep(400)
    piece.letGo(); await sleep(1200); await shot(); if ((await here(page)).title !== 'The Journal') say(`gone back before a page has come, it comes all the same: ${JSON.stringify(await here(page))}`)
  }],
  ['lost-pictures', 'A picture that breaks off, one that is refused and one that never comes', async ({ page, door, say, shot, empty }) => {
    const rules: [RegExp, Fate][] = [[/_next\/image.*slow-wide/, 'cut'], [/_next\/image.*slow-hand/, 500], [/_next\/image.*slow-ring/, 'never']]
    door.fate = (asked) => rules.find(([what]) => what.test(asked))?.[1]
    await open(page, door.base + ARTICLE)
    for (const [n, how] of [[0, 'the one that breaks off'], [1, 'the one that is refused'], [2, 'the one that never comes']] as const) {
      const place = page.locator('main .media').nth(n); await middle(place); await shot()
      const sign = await broken(page); if (sign) say(`the browser shows its sign for a broken picture: ${sign}`)
      if (await empty(place, 25)) say(`nothing stands in the place of ${how}`)
    }
    // Whoever stays on the page gets them, as soon as the site can send them.
    rules.splice(0, 2); await middle(page.locator('main .media').nth(0))
    if (!(await until(async () => (await has(page.locator('main .media img').nth(0))) && (await has(page.locator('main .media img').nth(1))), 15000, 250))) say('nobody asks for them again'); await shot()
  }],
  ['lost-script', 'A script that never comes', async ({ page, door, say, shot, empty }) => {
    const last = (await (await fetch(door.base + '/contact')).text()).match(/<script src="([^"]+)" async/g)?.at(-1)?.match(/src="([^"]+)"/)?.[1], late = later(), menu = page.locator('#menu'), name = page.locator('header [data-open="menu"]'), shut = menu.locator('.menu-close'), stands = () => menu.isVisible(), away = async () => !(await stands())
    if (!last) return say('the page names no script')
    // First it never comes. (Afterwards the browser has it, and would not ask for it again.)
    door.fate = (asked) => (asked === last ? 'never' : undefined)
    const contact = async () => { await page.goto(door.base + '/contact', { waitUntil: 'commit' }); await page.locator('#enquire-form [name="name"]').waitFor(); await sleep(600) }
    await contact(); await shot(); if (await empty(page.locator('main h1'))) say('the page cannot be read')
    await name.tap(); const opens = await soon(stands); await sleep(200); await shot()
    if (opens) { await shut.tap(); if (!(await soon(away))) say('the menu cannot be shut'); await name.tap(); await soon(stands); await menu.locator('a[href="/shop"]').first().tap() } else { say('“Menu” leads nowhere'); await page.goto(door.base + '/shop', { waitUntil: 'commit' }) }
    await page.waitForURL('**/shop', { waitUntil: 'commit', timeout: 8000 }).catch(() => say('a link does not lead on')); await sleep(600); await shot()
    await contact(); await page.locator('#enquire-form [name="name"]').fill('Slow Line'); await page.locator('#enquire-form [name="phone"]').fill('9847000001')
    await page.locator('#enquire-form [type="submit"]').tap(); await page.waitForURL(/[?&]sent=/, { waitUntil: 'commit', timeout: 10000 }).catch(() => say(`the form cannot be sent, and leads to ${page.url()}`)); await sleep(800); await shot()
    const thanks = page.locator('#enquire-form .sent'); if (!(await soon(async () => { const b = await thanks.boundingBox(); return b && b.y >= 0 && b.y <= SCREEN.height }))) say('whoever sends the form is not told that it has arrived')
    // Then it comes late. "Menu" is pressed before it is there, and the menu stays when it comes.
    door.fate = (asked) => (asked === last ? late.comes : undefined)
    await page.goto(door.base + '/shop', { waitUntil: 'commit' }); await name.waitFor(); await sleep(600); await name.tap(); const answers = await soon(stands); await sleep(200); await shot()
    if (!answers) say('“Menu” does nothing before the script has come')
    late.letGo(); await listens(page); await sleep(300); await shot()
    if (!(await soon(() => menu.evaluate((d: HTMLDialogElement) => d.open)))) return say('the menu is gone as soon as the script has come')
    await shut.tap(); if (!(await soon(away))) say('the menu, opened before the script had come, cannot be shut afterwards')
  }],
  ['lost-typefaces', 'The typefaces never come', async ({ page, door, say, shot, empty }) => {
    door.fate = (asked) => (/\.woff2/.test(asked) ? 'never' : undefined)
    for (const path of ['/', ARTICLE]) {
      await page.goto(door.base + path, { waitUntil: 'commit' }); await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0); await sleep(500); await shot()
      for (const what of ['main h1', 'main h1 ~ p']) if (await empty(page.locator(what).first())) say(`${path}: the words of “${what}” are not drawn`)
    }
  }],
  ['tunnel', 'The line is gone for ten seconds, and comes back', async ({ page, door, say, shot, empty, push, gone, back }) => {
    const late = later(), first = page.locator('.gallery [data-zoom]').first()
    door.fate = (asked) => (/_next\/image/.test(asked) ? late.comes : undefined)
    await open(page, door.base + PIECE); await shot()
    await gone(); const since = Date.now(); await sleep(1200); await shot()
    const looks = async (when: string, place: Locator) => { const sign = await broken(page); if (sign) say(`${when} the browser shows its sign for a broken picture: ${sign}`); if (await empty(place, 25)) say(`${when} nothing stands in the place of the picture`) }
    await looks('When the line goes,', first)
    await push(-270); await shot(); await looks('While it is gone,', page.locator('.gallery [data-zoom]').nth(1))
    late.letGo(); door.fate = () => undefined
    await sleep(10_000 - (Date.now() - since)); await back()
    if (!(await until(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.gallery img, header img')].every((i) => i.complete && i.naturalWidth)), 15000, 250))) say('when it is back, the pictures do not come any more'); await shot()
  }],
  ['tunnel-link', 'A link is tapped while the line is gone', async ({ page, door, say, note, shot, push, gone, back }) => {
    door.fate = (asked) => (/slow-article.*for the next page/.test(asked) ? 'never' : undefined)
    await open(page, door.base + '/journal'); await gone(); await sleep(400)
    const link = page.locator('main a[href="/journal/slow-article"]').first()
    await link.tap(); await sleep(2500); await shot()
    // The page may stay and wait for the line, or give way to what the browser itself says about it. In either case the link leads on when the line is back, at the latest after one more tap, or when the page is asked for again.
    const stays = page.url().startsWith(door.base)
    if (stays) { const { y } = await here(page); await push(0, -250); if (!(await soon(async () => (await here(page)).y > y))) say('the page stays, and can no longer be moved') }
    note(`A link tapped without a line: ${stays ? 'the page stays and waits' : 'what the browser itself says about the line takes the place of the page'}.`)
    door.fate = () => undefined; await sleep(3000); await back()
    const come = () => until(async () => (await here(page).catch(() => null))?.path === ARTICLE, 8000, 200)
    if (!(await come())) { await (stays ? link.tap({ timeout: 2000 }) : page.reload({ waitUntil: 'commit' })).catch(() => {}); if (!(await come())) say('when the line is back, the link leads nowhere') } await shot()
  }],
]

export async function slowLine(base: string, admin: { email: string; password: string }) {
  await check('slow-line', 'A slow line: every kind of page as it comes, its pictures and films, the way from page to page, and what never comes', async ({ fail, note }) => {
    fs.mkdirSync(SCREENS, { recursive: true })
    const begun = Date.now(), { takeAway } = await furnish(base, admin)
    try {
      for (const [, path] of KINDS) if (!(await until(async () => (await fetch(base + path)).status === 200, 20000, 500))) return fail(`${path} did not appear`)
      // The smaller copies of the pictures are made when they are first asked for. That is this machine's time and not the line's.
      await Promise.all(KINDS.map(async ([, path]) => {
        const html = await (await fetch(base + path)).text()
        for (const url of new Set([...html.matchAll(/\/_next\/image\?url=[^"\s\\&]+&amp;w=\d+&amp;q=\d+/g)].map((m) => m[0].replaceAll('&amp;', '&')))) { const r = await fetch(base + url, { headers: { accept: 'image/avif,image/webp,*/*' } }), said = Buffer.from(await r.arrayBuffer()); if (!r.ok) fail(`${path}: a picture is answered ${r.status} when it is asked for the first time: ${url}, ${said.toString().slice(0, 120)}`) }
      }))
      const browser = await openChromium(), wrong = await door(base, FAULTS), { rate, took: pace } = await slower(browser), times: [string, Awaited<ReturnType<typeof comes>>][] = [], heard: string[] = [], ready = Date.now()
      // Words that wait for their typeface wait long enough to be seen waiting.
      wrong.fate = (asked) => (/\.woff2/.test(asked) ? sleep(6000) : undefined)
      const jobs = [
        ...KINDS.map(([name, path]) => async () => { times.push([path, await comes(browser, rate, base, path, fail, name)]) }),
        ...KINDS.map(([, path]) => () => wakes(browser, base, path, fail)),
        ...TRIALS.map(([name, what, run]) => async () => { const t = await trial(browser, base, (m) => fail(`${what}: ${m}.`), note); await run(t).catch(async (e: Error) => { t.say(`it stopped, ${e.message.split('\n').slice(0, 4).join(' ').slice(0, 300)}`); await t.shot().catch(() => {}) }); await t.done(name) }),
        ...[...new Set(FAULTS.map((f) => f.at))].filter((at) => typeof at === 'string').map((path) => async () => { await comes(browser, rate, wrong.base, path, (m) => heard.push(m)) }),
        async () => { await wakes(browser, wrong.base, STORY, (m) => heard.push(m)) },
      ]
      await Promise.all(Array.from({ length: 5 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job() }))
      for (const f of FAULTS) if (!heard.some((m) => f.says.test(m))) fail(`Nobody notices ${f.what}, put into a copy of the site on purpose. It says: ${heard.filter((m) => typeof f.at === 'string' && m.startsWith(f.at)).slice(0, 3).join(' | ').slice(0, 300) || 'nothing'}`)
      for (const s of wrong.stale) fail(`A planted fault has gone out of date: ${s}`)
      for (const [path, { words, took, shift, heavy, made }] of times) note(`${path}: the first words after ${(words / 1000).toFixed(1)} s, everything in sight after ${(took / 1000).toFixed(1)} s and ${Math.round(heavy / 1024)} kB, jumps of ${shift.toFixed(3)} in all.${made.length ? ` Smaller copies made only then: ${few(made)}.` : ''}`)
      note(`${TRIALS.length} trials, and ${new Set(FAULTS.map((f) => f.what)).size} faults put into a copy of the site and noticed. The entries were ready after ${((ready - begun) / 1000).toFixed(0)} s, and all of it took ${((Date.now() - begun) / 1000).toFixed(0)} s. The phone was ${rate.toFixed(1)} times as slow as this machine, which takes ${pace.toFixed(0)} ms for its piece of work.`)
    } finally {
      const { auth } = await workbench(base, admin), sent = await (await fetch(`${base}/api/enquiries?where[name][equals]=Slow%20Line&limit=20&depth=0`, { headers: auth })).json().catch(() => null) as { docs?: { id: number }[] } | null
      for (const { id } of sent?.docs ?? []) await fetch(`${base}/api/enquiries/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
      await takeAway()
    }
  }, 10 * 60_000)
}
