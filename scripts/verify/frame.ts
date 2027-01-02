import type { Browser, Page } from '@playwright/test'
import sharp from 'sharp'
import { check, openChromium, until } from './lib'
import { barriers } from './look'
import { rich, workbench } from './templates'

type Say = (m: string) => void
/** As long as the admin lets a notice be, in words as wide as real ones. */
const NOTICE = 'Both boutiques are closed from Tuesday, 13 April to Thursday, 15 April for Vishu, as ever.'
const SIZES = [[320, 568], [360, 740], [390, 844], [900, 700], [1280, 800]] as const

/** The notice and the logos on one page, as they stand at this size. */
async function around(page: Page, url: string, width: number, height: number, fail: Say) {
  await page.setViewportSize({ width, height })
  await page.goto(url, { waitUntil: 'networkidle' })
  const at = `at ${width} px`, look = await page.evaluate(() => {
    const box = (e: Element | null) => { const r = e?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height } : null }
    const words = document.querySelector('.notice > *'), range = document.createRange()
    if (words) range.selectNodeContents(words)
    return {
      notice: box(document.querySelector('.notice')), header: box(document.querySelector('header')), link: words?.tagName === 'A', lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, wide: document.documentElement.scrollWidth - innerWidth,
      logos: [...document.querySelectorAll<HTMLImageElement>('header .sign, .foot .sign')].map((i) => ({ ...box(i)!, natural: i.naturalWidth, shown: i.clientWidth, shape: i.naturalWidth / i.naturalHeight, high: i.clientHeight })),
      name: box(document.querySelector('header .wordmark')), menu: box(document.querySelector('header [data-open="menu"]')),
    }
  })
  if (!look.notice || !look.header) return fail(`${at} no notice stands above the header`)
  if (look.notice.top < -1 || look.notice.bottom > look.header.top + 1) fail(`${at} the notice does not stand above the header`)
  if (look.lines > 2) fail(`${at} a notice of the full length takes ${look.lines} lines`)
  if (!look.link || look.notice.height < 44) fail(`${at} the line of the notice is not one link to press, 44 px high`)
  if (look.wide > 1) fail(`${at} the page is ${look.wide} px too wide with a notice and a wide logo`)
  if (look.logos.length !== 2) fail(`${at} the logo of the house stands in ${look.logos.length} places of the page instead of 2`)
  for (const l of look.logos) {
    if (!l.natural) fail(`${at} a logo did not come`)
    else if (l.natural > Math.max(64, l.shown * 3.2)) fail(`${at} a logo is fetched ${l.natural} px wide and shown ${l.shown} px wide`)
  }
  if (look.name && look.menu && look.name.right > look.menu.left) fail(`${at} the name of the house lies over the Menu button`)
  await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' })); await page.waitForTimeout(150)
  if (await page.evaluate(() => document.querySelector('.notice')!.getBoundingClientRect().bottom > 0)) fail(`${at} the notice does not go with the page`)
  const long = await page.evaluate(() => { const words = document.querySelector('.notice > *')!; words.textContent = 'Werkstattbesichtigung'.repeat(4); return document.documentElement.scrollWidth - innerWidth })
  if (long > 1) fail(`${at} one long word in the notice makes the page ${long} px too wide`)
}

/** The menu with links beneath its entries and with pictures, as somebody meets it who opens it at this size. */
async function inMenu(page: Page, width: number, fail: Say) {
  const at = `at ${width} px`, asked: string[] = [], note = (r: { url: () => string }) => { if (/frame-menu/.test(r.url())) asked.push(r.url()) }
  page.on('request', note)
  await page.reload({ waitUntil: 'networkidle' })
  if (asked.length) fail(`${at} the pictures of the menu are fetched before anybody opens it`)
  await page.locator('header [data-open="menu"]').click(); await page.waitForTimeout(700)
  const look = () => page.evaluate(() => {
    const inSight = (at: string) => { const r = document.querySelector(at)?.getBoundingClientRect(); return Boolean(r && r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(at)) }
    return { low: [...document.querySelectorAll('#menu .under a')].filter((a) => a.getBoundingClientRect().height < 43.5).map((a) => a.textContent), links: [...document.querySelectorAll('#menu .under a')].map((a) => a.textContent), close: inSight('#menu [data-close]'), act: inSight('#menu .menu-foot .btn'), last: (() => { const r = [...document.querySelectorAll('#menu .menu-list > li > a')].at(-1)!.getBoundingClientRect(); return r.bottom })(), foot: document.querySelector('#menu .menu-foot')!.getBoundingClientRect().top, seen: [...document.querySelectorAll('#menu .menu-pic')].filter((p) => getComputedStyle(p).display !== 'none' && Number(getComputedStyle(p).opacity) > 0.9).length }
  })
  const first = await look()
  if (first.links.join() !== 'Care,Rings,Necklaces') fail(`${at} the links beneath an entry are ${first.links.join(', ')}`)
  if (first.low.length) fail(`${at} a link beneath an entry is lower than 44 px: ${first.low.join(', ')}`)
  if (!first.close || !first.act) fail(`${at} Close or the button is not in sight when the menu opens`)
  await page.locator('#menu .menu-list > li').last().evaluate((li) => li.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(150)
  const end = await look()
  if (!end.close || !end.act) fail(`${at} Close or the button is out of reach at the end of a long menu`)
  if (end.last > end.foot + 1) fail(`${at} the last entry of a long menu stays beneath the buttons`)
  // Whoever goes on with the keyboard sees where they are. What is fixed at the top and at the foot of the menu must not lie over it.
  await page.locator('#menu .menu-home').focus()
  const beneath: string[] = []
  for (let i = 0; i < first.links.length + 8; i++) {
    await page.keyboard.press('Tab')
    const lost = await page.evaluate(() => { const a = document.activeElement!, r = a.getBoundingClientRect(), e = document.elementFromPoint(r.left + Math.min(8, r.width / 2), r.top + r.height / 2); return a.closest('#menu .menu-list') && !(e && (a.contains(e) || e.contains(a))) ? a.textContent : null })
    if (lost) beneath.push(lost)
  }
  if (beneath.length) fail(`${at} what the keyboard is on lies beneath the edge of the menu: ${beneath.join(', ')}`)
  const entry = page.locator('#menu .menu-list > li').first()
  await entry.scrollIntoViewIfNeeded(); await entry.locator('> a').hover(); await page.waitForTimeout(500)
  const { seen } = await look()
  if (width < 900 ? seen || asked.length : seen !== 1 || !asked.length) fail(`${at} ${seen} pictures of the menu are seen and ${asked.length} were fetched, with the pointer on an entry that has one`)
  page.off('request', note)
}

/** What the house can put around every page and beside its texts. Nobody has filled in any of it on a new site, so the other checks never meet it. */
export async function frameChecks(base: string, admin: { email: string; password: string }) {
  await check('frame', 'A notice, links and pictures in the menu, the logo of the house, tags, details and the logo of a newspaper', async ({ fail, note }) => {
    const { auth, post, send, upload } = await workbench(base, admin), made: [string, number][] = [], before: [string, object][] = []
    const need = async (list: string, data: object) => { const r = await post(`/api/${list}`, { _status: 'published', ...data }); if (!r.doc) throw new Error(`Could not create one of ${list}: ${JSON.stringify(r).slice(0, 300)}`); made.push([list, r.doc.id]); return r.doc.id }
    const set = async (global: string, data: object) => { const r = await fetch(`${base}/api/globals/${global}`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) }); if (!r.ok) throw new Error(`Could not save ${global}: ${(await r.text()).slice(0, 300)}`) }
    // Dates and the last words of a line are tied together with spaces that do not break.
    const read = async (path: string) => (await (await fetch(base + path)).text()).replaceAll('\u00a0', ' ')
    let browser: Browser | undefined
    try {
      for (const [global, boxes] of [['site-settings', ['logo']], ['navigation', ['menu']], ['announcements', ['items']]] as const) { const now = (await (await fetch(`${base}/api/globals/${global}?depth=0`, { headers: auth })).json()) as Record<string, unknown>; before.push([global, Object.fromEntries(boxes.map((b) => [b, now[b] ?? null]))]) }
      const logo = await send('/api/media', { name: 'frame-logo.png', type: 'image/png', bytes: await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="260"><circle cx="130" cy="130" r="100" fill="none" stroke="#c9a55f" stroke-width="20"/><path d="M280 130H1180" stroke="#c9a55f" stroke-width="40"/></svg>')).png().toBuffer() }, { alt: 'A ring and a line', provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' })
      const [one, two, press] = [await upload('frame-menu-one.jpg', 40, { alt: 'A plain ground' }, 900, 1125), await upload('frame-menu-two.jpg', 200, { alt: 'A plain ground' }, 900, 1125), await upload('frame-press.jpg', 90, { alt: 'A plain ground' }, 600, 160)]
      for (const id of [logo, one, two, press]) made.push(['media', id])
      const faqs = [await need('faqs', { question: 'How long is a ring made?', answer: 'Two weeks.', detail: rich('A detail that somebody opens.') }), await need('faqs', { question: 'Who sets the stones?', answer: 'Our own setters.' })]
      const said = await need('testimonials', { source: 'The Made Up Times', text: 'A quiet house.', kind: 'press', link: 'https://press.invalid/a', logo: press })
      for (const title of ['Care', 'Rings', 'Necklaces']) await need('pages', { title, slug: `frame-${title.toLowerCase()}` })
      await need('pages', { title: 'What surrounds a page', slug: 'frame-page', layout: [{ blockType: 'richText', body: rich(...Array<string>(12).fill('Words that give the page some length, as long as those of a real one would be, and a little longer.')) }, { blockType: 'faqGroup', heading: 'Asked', faqs: [faqs[0]] }, { blockType: 'faqGroup', heading: 'Asked as well', faqs }, { blockType: 'testimonial', testimonial: said }] })
      const author = await need('authors', { name: 'Frame Author', credentials: 'Test' }), article = (title: string, more: object) => need('journal', { title, slug: `frame-${title.toLowerCase().replaceAll(' ', '-')}`, summary: 'Of the test.', directAnswer: 'An answer.', author, ...more })
      await article('Old but near', { tags: ['Frame 7713'], publishedOn: '2019-01-01T00:00:00.000Z' }); await article('With tags', { tags: [' frame 7713 '], publishedOn: '2026-12-01T00:00:00.000Z', faqs })
      await set('site-settings', { logo })
      await set('navigation', { menu: [{ label: 'The Boutique', link: '/shop', description: 'Finished pieces.', featuredMedia: one, children: [{ label: 'Care', link: '/frame-care' }, { label: 'Nowhere', link: '/frame-not-there' }, { label: 'Rings', link: '/frame-rings' }, { label: 'Necklaces', link: '/frame-necklaces' }] }, { label: 'What surrounds a page', link: '/frame-page', featuredMedia: two }, ...['The Journal', 'Our answers', 'Where we are', 'How we work', 'Who we are', 'The last entry'].map((label) => ({ label, link: '/journal' }))] })
      await set('announcements', { items: [{ text: 'Long over.', until: '2020-01-01T00:00:00.000Z' }, { text: NOTICE, link: '/frame-care' }, { text: 'One that waits.' }] })
      if (!(await until(async () => (await read('/frame-page')).includes('class="notice"'), 30_000, 500))) return fail('The notice does not appear on a page')

      const page = await read('/frame-page'), art = await read('/journal/frame-with-tags'), asked = (html: string) => [...html.matchAll(/"@type":"FAQPage"/g)].length
      for (const path of ['/', '/shop', '/journal', '/contact', '/no-such-page-here']) { const html = await read(path); if (!html.includes(NOTICE)) fail(`The notice is not on ${path}`); if (/Long over|One that waits/.test(html)) fail(`${path} shows a second notice`) }
      if (!(await read('/llms.txt')).includes(`## At the moment\n- ${NOTICE}`)) fail('The file for assistants does not say the notice')
      if (!/"logo":"http[^"]*frame-logo/.test(page)) fail('Search engines are not told the logo of the house')
      if (asked(page) !== 1 || asked(art) !== 1) fail(`The questions of a page are told ${asked(page)} times and those of an article ${asked(art)} times`)
      if (!art.includes('"keywords":["frame 7713"]')) fail('The tags of an article are not told to search engines')
      if (!/Read next[\s\S]*?href="\/journal\/frame-old-but-near"/.test(art)) fail('The article with the same tag does not stand first under “Read next”')
      for (const [where, html] of [['a section', page], ['an article', art]]) if (!html.includes('A detail that somebody opens.')) fail(`The detail of a question is not shown in ${where}`)
      if (!/<blockquote>[\s\S]*?frame-press[\s\S]*?A quiet house/.test(page)) fail('The logo of a newspaper does not stand above its words')
      const card = await fetch(`${base}/share.png`); if (!card.ok || card.headers.get('content-type') !== 'image/png') fail(`The card for sharing does not come with a logo of the house (${card.status})`)

      browser = await openChromium()
      // For each size a browser that has seen nothing yet: a picture it still holds is there at once, and nobody could say when it was asked for.
      for (const [width, height] of SIZES) { const fresh = await browser.newContext(), one = await fresh.newPage(); await around(one, base + '/frame-page', width, height, fail); await inMenu(one, width, fail); await fresh.close() }
      const wide = await (await browser.newContext()).newPage()
      for (const width of [390, 1280]) {
        await wide.setViewportSize({ width, height: 800 }); await wide.goto(base + '/frame-page', { waitUntil: 'networkidle' })
        for (const m of await barriers(wide)) fail(`With all of it, at ${width} px: ${m}`)
        await wide.reload(); await wide.locator('header [data-open="menu"]').click(); await wide.waitForTimeout(700)
        for (const m of await barriers(wide)) fail(`With the menu open, at ${width} px: ${m}`)
      }
      await wide.goto(base + '/frame-page'); await wide.emulateMedia({ media: 'print' }); if (await wide.locator('.notice').isVisible()) fail('The notice stands on paper'); await wide.emulateMedia({ media: null })
      const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage()
      await plain.goto(base + '/frame-page#menu'); if (!(await plain.locator('#menu .under a').first().isVisible())) fail('Without JavaScript the links beneath an entry are not seen')
      // The measures themselves: what is wrong on purpose has to be noticed.
      const noticed = async (what: string, wrong: RegExp, rules: string, look: (say: Say) => Promise<void>) => { const said: string[] = []; await wide.route(/\/frame-page/, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace('</head>', `<style>${rules}</style></head>`) }) }); await look((m) => said.push(m)); await wide.unroute(/\/frame-page/); if (!said.some((m) => wrong.test(m))) fail(`Nobody notices ${what}: ${said.join('; ') || 'nothing was said'}`) }
      const again = (say: Say) => around(wide, base + '/frame-page', 390, 844, say)
      await noticed('a notice in large letters', /takes \d lines/, '.notice{font-size:22px!important}', again)
      await noticed('a notice that stays', /does not go with the page/, '.notice{position:sticky!important;top:0;z-index:99}', again)
      await noticed('small links in the menu', /lower than 44 px/, '#menu .under a{min-height:0!important}', async (say) => { await again(say); await inMenu(wide, 390, say) })
      await noticed('a long word in a notice', /one long word/, '.notice > *{overflow-wrap:normal!important}', again)
      await noticed('a place of the keyboard that nobody sees', /lies beneath the edge/, '#menu .panel{scroll-padding:0!important}', async (say) => { await around(wide, base + '/frame-page', 320, 568, say); await inMenu(wide, 320, say) })
      await noticed('a button that is out of reach', /out of reach|not in sight/, '#menu .menu-foot{position:static!important}', async (say) => { await around(wide, base + '/frame-page', 320, 568, say); await inMenu(wide, 320, say) })
      note(`At ${SIZES.map(([w]) => w).join(', ')} px. Put wrong on purpose and noticed: the size of a notice, one that stays, links that are too small, buttons out of reach, a word that is too long, a place of the keyboard beneath the edge.`)
    } finally {
      await browser?.close()
      for (const [global, data] of before) await set(global, data).catch((e) => fail(String(e)))
      for (const [list, id] of made.reverse()) await fetch(`${base}/api/${list}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
    }
  })
}
