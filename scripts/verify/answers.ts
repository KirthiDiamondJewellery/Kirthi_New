import type { Browser, Page } from '@playwright/test'
import { check, openChromium, sleep, until } from './lib'
import { rich, workbench } from './templates'

/** From the finger to the next picture on the glass, in ms: the brief asks for no more (INP, section 8). */
const GOOD = 200
/** A phone in the middle of the market is about four times as slow as GitHub's machines usually are, on which this piece of work takes USUAL ms. Now and then one of them is much slower than the others: then the phone is slowed down less. */
const USUAL = 550
const PHONE = { viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
const ROUNDS = 3

type Answer = { name: string; ms: number; waited: number; worked: number; on: string }
const isOpen = (page: Page, id: string) => page.evaluate((id) => (document.getElementById(id) as HTMLDialogElement | null)?.open ?? false, id)
const path = (page: Page) => page.evaluate(() => location.pathname)
const median = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]

/** What visitors do most, in the order of one visit. Each names what it touches, and says whether the page did what was wanted. */
const DEEDS: { what: string; needs: string; act: (page: Page) => Promise<unknown> }[] = [
  { what: 'a photograph is opened large', needs: 'main .gallery [data-zoom]', act: async (p) => { await p.locator('main .gallery [data-zoom]').first().tap(); return until(() => isOpen(p, 'viewer'), 4000, 50) } },
  { what: 'the next photograph is asked for', needs: 'main .gallery [data-zoom] ~ [data-zoom]', act: async (p) => { const count = p.locator('#viewer .viewer-count'), was = await count.textContent(); await p.locator('#viewer [data-turn="1"]').tap(); return until(async () => (await count.textContent()) !== was, 4000, 50) } },
  { what: 'the large photograph is closed', needs: 'main .gallery [data-zoom]', act: async (p) => { await p.locator('#viewer [data-close]').first().tap(); return until(async () => !(await isOpen(p, 'viewer')), 4000, 50) } },
  { what: 'the handle between two pictures is put elsewhere', needs: 'main input[type="range"]', act: async (p) => {
    const slide = p.locator('main input[type="range"]').first(), box = (await slide.boundingBox())!, was = await slide.inputValue(), right = Number(was) < 50
    await p.touchscreen.tap(box.x + box.width * (right ? 0.85 : 0.15), box.y + box.height / 2)
    return until(async () => (await slide.inputValue()) !== was, 4000, 50)
  } },
  { what: 'a question is opened', needs: 'main details:not([open]) summary', act: async (p) => { const shut = p.locator('main details:not([open]) summary'), was = await shut.count(); await shut.first().tap(); return until(async () => (await shut.count()) < was, 4000, 50) } },
  { what: 'the kinds of pieces are opened', needs: 'main [data-open="kinds"]', act: async (p) => { await p.locator('main [data-open="kinds"]').tap(); return until(() => isOpen(p, 'kinds'), 4000, 50) } },
  { what: 'a kind is chosen', needs: 'main #kinds a[href^="/shop/kinds/"]', act: async (p) => { await p.locator('#kinds a[href^="/shop/kinds/"]').first().tap(); return until(async () => (await path(p)).startsWith('/shop/kinds/'), 8000, 50) } },
  { what: 'the request is opened', needs: '.dock [data-open="enquire"]', act: async (p) => { await p.locator('.dock [data-open="enquire"]:visible').last().tap(); return until(() => isOpen(p, 'enquire'), 4000, 50) } },
  { what: 'a name is typed', needs: '.dock [data-open="enquire"]', act: async (p) => { const field = p.locator('#enquire input[name="name"]'); await field.tap(); await p.keyboard.type('Test', { delay: 90 }); return until(async () => (await field.inputValue()).endsWith('Test'), 4000, 50) } },
  { what: 'the request is closed', needs: '.dock [data-open="enquire"]', act: async (p) => { await p.locator('#enquire [data-close]').first().tap(); return until(async () => !(await isOpen(p, 'enquire')), 4000, 50) } },
  { what: 'the menu is opened', needs: 'header [data-open="menu"]', act: async (p) => { await p.locator('header [data-open="menu"]').tap(); return until(() => isOpen(p, 'menu'), 4000, 50) } },
  { what: 'a name in the menu is chosen', needs: '#menu a[href="/journal"]', act: async (p) => { await p.locator('#menu a[href="/journal"]').first().tap(); return until(async () => (await path(p)) === '/journal', 8000, 50) } },
]

/** The same for somebody who buys, in a house that sells: from the page of a piece to the form, and how it reaches them. */
export const BUYING: typeof DEEDS = [
  { what: '“Buy this piece” at the foot leads to the button in the page', needs: '.dock [data-only="buy"]', act: async (p) => { await p.locator('.dock [data-only="buy"]').tap(); return until(async () => (await p.locator('main #buy .btn.primary').evaluate((b) => { const r = b.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight })) && !(await p.locator('.dock').isVisible()), 4000, 50) } },
  { what: '“Buy this piece” opens the form', needs: 'main #buy .btn.primary', act: async (p) => { await p.locator('main #buy .btn.primary').tap(); return until(async () => (await path(p)).startsWith('/buy/') && (await p.locator('main [name=delivery]').count()) > 1, 10_000, 50) } },
  ...([['a courier is chosen', 'courier'], ['collecting it is chosen', 'collect']] as const).map(([what, way]) => ({ what, needs: `main [name=delivery][value=${way}]`, act: async (p: Page) => { const one = p.locator(`main [name=delivery][value=${way}]`); await one.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await one.tap(); return until(() => one.isChecked(), 4000, 50) } })),
]

/** Runs in the page from its first moment on, and notes every tap and every key that takes longer than one picture of the glass to answer. */
const listen = () => {
  const w = window as unknown as { answers: Answer[] }
  w.answers = []
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as unknown as (PerformanceEntry & { interactionId: number; processingStart: number; processingEnd: number; target: Element | null })[]) if (e.interactionId) {
      w.answers.push({ name: e.name, ms: Math.round(e.duration), waited: Math.round(e.processingStart - e.startTime), worked: Math.round(e.processingEnd - e.processingStart), on: e.target ? `${e.target.tagName.toLowerCase()} “${(e.target.getAttribute('aria-label') || e.target.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)}”` : '' })
    }
  }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit)
}

/** One visit by finger on the slow phone: what was done, and the slowest answer to it. */
async function visit(browser: Browser, rate: number, url: string, deeds: typeof DEEDS, say: (m: string) => void, spoil?: () => void) {
  const context = await browser.newContext(PHONE), page = await context.newPage(), talk = await context.newCDPSession(page), got = new Map<string, Answer>()
  try {
    await page.addInitScript(listen)
    if (spoil) await page.addInitScript(spoil)
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(document.querySelector<HTMLElement>('.thread')?.style.transform), null, { timeout: 20_000 })
    await talk.send('Emulation.setCPUThrottlingRate', { rate })
    for (const { what, needs, act } of deeds) {
      if (!(await page.locator(needs).count())) continue
      // Whoever sees where to tap has first brought it into sight, and rests a moment there.
      if (needs.startsWith('main')) await page.locator(needs).first().evaluate((e) => { if (!document.querySelector('dialog[open]')) e.scrollIntoView({ block: 'center', behavior: 'instant' }) })
      await sleep(700)
      await page.evaluate(() => { (window as unknown as { answers: unknown[] }).answers.length = 0 })
      if (!(await act(page))) { say(`${what}: nothing happens`); continue }
      await sleep(400)
      const all = await page.evaluate(() => (window as unknown as { answers: Answer[] }).answers)
      got.set(what, all.sort((a, b) => b.ms - a.ms)[0] ?? { name: '', ms: 16, waited: 0, worked: 0, on: '' })
    }
  } finally { await context.close() }
  return got
}

/** The first page beneath a list that the site tells search engines about. */
const firstOf = async (base: string, list: string) => {
  const map = await (await fetch(base + '/sitemap.xml')).text().catch(() => '')
  return [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname).find((p) => p.startsWith(list) && p.split('/').length === list.split('/').length)
}

type Say = (m: string) => void
/** Does these deeds on each of these pages, as often as it takes for one slow moment of the machine not to count, and names every answer that comes too late. */
export async function measured(browser: Browser, base: string, paths: string[], deeds: typeof DEEDS, fail: Say, note: Say) {
  const work = await browser.newPage()
  const pace = await work.evaluate(() => { const t = performance.now(); let x = 1; for (let i = 0; i < 1e8; i++) x = (x * 31 + i) | 0; return performance.now() - t + (x ? 0 : 1) })
  await work.close()
  const rate = Math.min(6, Math.max(1, (4 * USUAL) / pace)), tried = new Set<string>()
  for (const path of paths) {
    const rounds: Map<string, Answer>[] = []
    for (let n = 0; n < ROUNDS; n++) rounds.push(await visit(browser, rate, base + path, deeds, (m) => fail(`${path}: ${m}`)))
    const took: [string, number][] = []
    for (const { what } of deeds) {
      const all = rounds.flatMap((r) => r.get(what) ?? [])
      if (!all.length) continue
      const ms = median(all.map((a) => a.ms)), a = all.find((a) => a.ms === ms)!
      tried.add(what); took.push([what, ms])
      if (ms > GOOD) fail(`${path}: ${what}, and that is answered only after ${ms} ms, ${GOOD} are allowed (${all.map((a) => a.ms).join(', ')}). The page was busy with something else for ${a.waited} ms and worked on it for ${a.worked} ms (${a.name} on ${a.on})`)
    }
    note(`${path}: ${took.sort((a, b) => b[1] - a[1]).map(([what, ms]) => `${what}, ${ms} ms`).join('; ')}.`)
  }
  return { rate, pace, tried }
}

/**
 * How soon the page answers a finger. Lighthouse loads a page and touches nothing, so it cannot say. On this machine a page with
 * everything on it is made for it. On a site that is online its own pages are taken, and nothing is sent or written.
 */
export async function answerChecks(base: string, admin?: { email: string; password: string }) {
  await check('answers', 'A finger is answered within 200 ms on a slow phone: photographs, slider, questions, request, typing, menu', async ({ fail, note }) => {
    const { auth, post, upload } = admin ? await workbench(base, admin) : { auth: {}, post: null, upload: null }, made: [string, number][] = []
    try {
      let paths = ['/', '/shop', ...(await Promise.all(['/shop/', '/journal/'].map((l) => firstOf(base, l)))).filter((p) => p !== undefined)]
      if (post && upload) {
        const photos: number[] = []
        for (const hue of [30, 120, 210]) { const id = await upload(`answers-${hue}.jpg`, hue, { alt: `Test picture ${hue}` }, 1600, 2000); made.push(['media', id]); photos.push(id) }
        const faqs: number[] = []
        for (let i = 1; i <= 12; i++) { const q = await post('/api/faqs', { question: `Question number ${i}, as long as a real one is?`, answer: 'An answer in two or three sentences. It is as long as those of the house.', _status: 'published' }); if (q.doc) { faqs.push(q.doc.id); made.push(['faqs', q.doc.id]) } }
        const steps = photos.map((media, i) => ({ title: `Step ${i + 1}`, text: 'What is done at this step, in two or three sentences.', media }))
        const page = await post('/api/pages', { title: 'Answers to a finger', slug: 'verify-answers', introduction: 'A page with everything a visitor can touch.', _status: 'published', layout: [
          { blockType: 'gallery', style: 'swipe', items: photos.map((item) => ({ item })) }, { blockType: 'richText', body: rich('Words between two sections. '.repeat(40)) },
          { blockType: 'beforeAfter', before: photos[0], after: photos[1], beforeLabel: 'Drawing', afterLabel: 'Finished piece' }, { blockType: 'scrollSequence', heading: 'Three steps', steps },
          { blockType: 'faqGroup', heading: 'Questions', faqs }, { blockType: 'gallery', style: 'grid', items: photos.map((item) => ({ item })) }, { blockType: 'richText', body: rich('Words that stand after it. '.repeat(60)) }] })
        if (!page.doc) return fail('Could not create the page: ' + JSON.stringify(page).slice(0, 300))
        made.push(['pages', page.doc.id])
        // As many pieces as it takes for the Boutique to offer their kinds.
        for (let i = 1; i <= 12; i++) { const p = await post('/api/pieces', { name: `Answering piece ${i}`, slug: `answers-${i}`, category: i % 2 ? 'Ring' : 'Pendant', _status: 'published' }); if (!p.doc) return fail('Could not create a piece: ' + JSON.stringify(p).slice(0, 300)); made.push(['pieces', p.doc.id]) }
        if (!(await until(async () => (await fetch(base + '/verify-answers')).status === 200 && (await (await fetch(base + '/shop')).text()).includes('data-open="kinds"'), 20_000, 500))) return fail('The page, or the button in the Boutique, did not appear')
        paths = ['/verify-answers', '/shop']
      }
      const browser = await openChromium(), { rate, pace, tried } = await measured(browser, base, paths, DEEDS, fail, note)
      for (const { what } of DEEDS) if (!tried.has(what)) (admin ? fail : note)(`Not tried, because no page here has it: ${what}.`)
      // The measure itself: a page that is busy for a while with every tap has to be noticed.
      const late = await visit(browser, rate, base + paths[0], DEEDS.filter((d) => d.what === 'the menu is opened'), (m) => fail(`On a page that answers late, ${m}`), () => addEventListener('click', () => { const t = performance.now(); while (performance.now() - t < 260); }, true))
      if (!((late.get('the menu is opened')?.ms ?? 0) > GOOD)) fail(`Nobody notices a page that is busy for 260 ms with every tap: ${JSON.stringify([...late])}`)
      note(`The phone was ${rate.toFixed(1)} times as slow as this machine, which takes ${pace.toFixed(0)} ms for its piece of work. ${ROUNDS} visits to each page, and the middle one counts.`)
    } finally {
      for (const [collection, id] of made.reverse()) await fetch(`${base}/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
    }
  })
}
