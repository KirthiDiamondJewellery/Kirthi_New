import sharp from 'sharp'
import { paper } from '../../tests/paper'
import { filled } from './filled'
import { check, openChromium, until } from './lib'
import { shared, workbench } from './templates'
import { templatesInWebKit, type ByTap } from './webkit'

/**
 * What lies with somebody else, and what comes only after a tap: a film on YouTube or Vimeo, a map of Google, a piece turned
 * round, the paper of a certificate. No real film and no real map is ever loaded here: what a frame asks for is caught, read,
 * and answered by this file.
 */
const FILM = 'https://www.youtube.com/watch?v=aB3_-xYz012', VIMEO = 'https://vimeo.com/123456789', MAP = 'https://www.google.com/maps/embed?pb=!1m2!2d76.25!3d10.5'
const SIDES = 12

/** One of the photographs taken all round a piece: a plain ground with a bar that wanders, so that every side is another picture. */
const side = (i: number) => sharp({ create: { width: 800, height: 800, channels: 3, background: '#d9d2c4' } }).composite([{ input: { create: { width: 60, height: 500, channels: 3, background: { r: 20 * i, g: 90, b: 120 } } }, left: 40 + i * 55, top: 150 }]).jpeg().toBuffer()

/** The same by tap in the engine of an iPhone: one film, the map of a boutique, and a piece turned with the finger of a mouse, which is all that engine can play here. */
const byTap = (base: string, film: string, boutique: string, piece: string): ByTap => async (browser, fail, note) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true }), page = await ctx.newPage(), asked: string[] = [], here = new URL(base).host
  await ctx.route((u) => /^(http|ws)/.test(u.protocol) && u.host !== here, (r) => { asked.push(r.request().url()); return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><body>An answer of this test' }) })
  for (const [path, press, to] of [[film, /^Play the film/, /^https:\/\/www\.youtube-nocookie\.com\/embed\/aB3_-xYz012\?/], [boutique, /^Show the map/, /^https:\/\/www\.google\.com\/maps\/embed\?pb=/]] as const) {
    await page.goto(base + path, { waitUntil: 'load' }); await page.waitForTimeout(600)
    if (asked.length) fail(`${path}: before any tap ${asked[0]} was asked`)
    const one = page.locator('main .beyond').first(); await one.getByRole('button', { name: press }).tap()
    if (!(await until(async () => asked.length === 1, 8000, 100)) || !to.test(asked[0])) fail(`${path}: the tap asked ${asked.join(' and ') || 'nobody'}`)
    if (!(await one.locator('iframe').evaluate((f) => document.activeElement === f).catch(() => false))) fail(`${path}: the focus is not in what was opened`)
    asked.length = 0
  }
  await page.goto(base + piece, { waitUntil: 'load' }); await page.waitForTimeout(600)
  const track = page.locator('.gallery-track'), stop = page.locator('.sides'), says = () => stop.locator('input').getAttribute('aria-valuetext')
  await track.evaluate((t) => t.scrollTo({ left: [...t.children].findIndex((c) => c.matches('.sides')) * t.clientWidth, behavior: 'instant' })); await page.waitForTimeout(500)
  await stop.getByRole('button', { name: 'Turn the piece' }).tap()
  const canvas = stop.locator('canvas[data-there]')
  if (!(await until(async () => (await canvas.count()) === 1, 10000, 200))) return fail(`${piece}: nothing came that could be turned`)
  await page.waitForTimeout(1500); await canvas.evaluate((c) => c.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(300)
  const drawn = () => canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL().length), first = await drawn(), stage = (await canvas.boundingBox())!, x = stage.x + stage.width / 2, y = stage.y + stage.height / 2
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 120, y, { steps: 8 }); await page.mouse.up()
  if ((await says()) === `View 1 of ${SIDES}` || (await drawn()) === first) fail(`${piece}: the piece does not turn`)
  note('a film and a map were opened by a tap, and a piece was turned.')
  await ctx.close()
}

export async function elsewhereChecks(base: string, admin: { email: string; password: string }) {
  const { auth, post, send, upload } = await workbench(base, admin), made: [string, number][] = []
  const need = async (collection: string, data: unknown) => { const r = await post('/api/' + collection, data); if (!r.doc) throw new Error(`Could not create one of ${collection}: ${JSON.stringify(r).slice(0, 300)}`); made.push([collection, r.doc.id]); return r.doc.id }
  const photo = async (...a: Parameters<typeof upload>) => { const id = await upload(...a); made.push(['media', id]); return id }
  const remove = async (collection: string, id: number) => fetch(`${base}/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})

  await check('elsewhere', 'Films on YouTube and Vimeo, maps, a piece from all sides and the paper of a certificate: after a tap, by finger, by keyboard and without script', async ({ fail, note }) => {
    const lying = await photo('elsewhere-lying.jpg', 30, { alt: 'The stone is set', filmLink: FILM, captionsThere: true }, 1600, 900)
    const upright = await photo('elsewhere-upright.jpg', 210, { alt: 'The ring is polished', filmLink: VIMEO, nobodySpeaks: true }, 900, 1600)
    const still = await photo('elsewhere-still.jpg', 120, { alt: 'The street of the boutique', caption: 'Seen from the road', credit: 'Verification run' }, 1600, 1200)
    const ring = await photo('elsewhere-ring.jpg', 60, { alt: 'A ring' }, 1600, 2000), sides: number[] = []
    for (let i = 0; i < SIDES; i++) { sides.push(await send('/api/media', { name: `elsewhere-side-${i}.jpg`, type: 'image/jpeg', bytes: await side(i) }, { alt: `The ring, side ${i + 1}`, provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' })); made.push(['media', sides[i]]) }
    const letter = async (words: string, open: boolean) => { const id = await send('/api/documents', { name: `${words}.pdf`, type: 'application/pdf', bytes: paper(words) }, { kind: 'Certificate', visitorsMayOpen: open }); made.push(['documents', id]); return id }
    const open = await letter('elsewhere-open', true), closed = await letter('elsewhere-closed', false)
    const shop = await need('boutiques', { name: 'Map boutique', slug: 'elsewhere-boutique', streetAddress: '3 Test Road', locality: 'Kochi', phone: '+91 98470 86011', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], mapUrl: 'https://www.google.com/maps/place/x', mapEmbed: `<iframe src="${MAP}" width="600"></iframe>`, _status: 'published' })
    await need('pieces', { name: 'A ring to turn', slug: 'elsewhere-ring', images: [{ image: ring, role: 'hero' }], film: lying, spin: sides.map((item) => ({ item })), certificateLab: 'GIA', certificateNumber: '2141438171', certificateFile: open, _status: 'published' })
    await need('pages', { title: 'Films of other websites', slug: 'elsewhere', _status: 'published', layout: [
      { blockType: 'film', film: lying }, { blockType: 'film', film: upright }, { blockType: 'gallery', style: 'swipe', items: [{ item: still }, { item: lying }, { item: upright, caption: 'With a caption of its own' }] }, { blockType: 'image', media: lying, width: 'full' },
      { blockType: 'embed', url: MAP, title: 'The way to the boutique', picture: still }, { blockType: 'map', boutique: shop }, { blockType: 'certificate', heading: 'A report', laboratory: 'IGI', number: 'LG635416012', file: closed }] })
    await need('pages', { title: 'Films in little room', slug: 'elsewhere-narrow', _status: 'published', layout: [
      { blockType: 'gallery', style: 'grid', items: [{ item: lying }, { item: upright }] }, { blockType: 'imagePair', first: lying, second: upright }, { blockType: 'beforeAfter', before: lying, after: still }, { blockType: 'certificate', laboratory: 'GIA', number: '2141438171', image: lying, file: open }] })
    const PAGE = '/elsewhere', NARROW = '/elsewhere-narrow', RING = '/shop/elsewhere-ring', BOUTIQUE = '/elsewhere-boutique', PATHS = [PAGE, RING, BOUTIQUE]
    if (!(await until(async () => (await Promise.all([...PATHS, NARROW].map((p) => fetch(base + p)))).every((r) => r.status === 200), 20000, 500))) return fail('The pages of this check did not appear')

    const browser = await openChromium(), here = new URL(base).host
    try {
      for (const width of [320, 390, 768, 1280]) {
        const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 1024, isMobile: width < 768 }), page = await ctx.newPage(), asked: string[] = [], errors: string[] = []
        await ctx.route((u) => /^(http|ws)/.test(u.protocol) && u.host !== here, (r) => { asked.push(r.request().url()); return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><body>An answer of this test' }) })
        page.on('console', (m) => { if (m.type() === 'error' || /hydrat/i.test(m.text())) errors.push(m.text()) }); page.on('pageerror', (e) => errors.push(String(e)))
        for (const path of PATHS) { await page.goto(base + path, { waitUntil: 'load' }); await page.waitForTimeout(500); await shared(page, path, width, fail) }
        if (asked.length) fail(`@${width}: before any tap ${asked[0]} was asked`)

        // Every film and every map: one tap, the right address and no other, the focus in it, and nothing around it moves.
        for (const [path, want] of [[PAGE, [/^https:\/\/www\.youtube-nocookie\.com\/embed\/aB3_-xYz012\?/, /^https:\/\/player\.vimeo\.com\/video\/123456789\?/, null, null, /youtube-nocookie\.com\/embed\/aB3_-xYz012\?/, /^https:\/\/www\.google\.com\/maps\/embed\?pb=/, /^https:\/\/www\.google\.com\/maps\/embed\?pb=/]], [BOUTIQUE, [/^https:\/\/www\.google\.com\/maps\/embed\?pb=/]]] as [string, (RegExp | null)[]][]) {
          await page.goto(base + path, { waitUntil: 'load' }); await page.waitForTimeout(500)
          const all = page.locator('main .beyond'), n = await all.count()
          if (n !== want.length) { fail(`${path} @${width}: ${n} films and maps of ${want.length}`); continue }
          for (const [i, to] of want.entries()) {
            if (!to) continue
            const one = all.nth(i), button = one.getByRole('button'), name = `${path} @${width}, number ${i + 1}`
            await one.scrollIntoViewIfNeeded()
            if (!/^(Play the film|Show the map): \S/.test((await button.getAttribute('aria-label')) ?? '')) fail(`${name}: the button does not say of what it is`)
            const face = await one.locator('.btn').boundingBox(), folded = !(await one.locator('.media').count()), before = (await one.boundingBox())!.height
            if (!face || face.height < 44 || face.width < 44) fail(`${name}: the button is ${Math.round(face?.width ?? 0)} × ${Math.round(face?.height ?? 0)} px`)
            if (!/^(The film is on (YouTube|Vimeo)\. Once you play it|The map is from Google\. Once you open it), (YouTube|Vimeo|Google) knows that you were here\.$/.test((await one.locator('.note').innerText()).replace(/\s+/g, ' '))) fail(`${name}: nothing says who learns of the tap`)
            asked.length = 0
            if (width < 1024) await button.tap(); else { await button.focus(); await page.keyboard.press('Enter') }
            const frame = one.locator('iframe')
            if (!(await until(async () => (await frame.count()) === 1 && asked.length > 0, 8000, 100))) { fail(`${name}: nothing came after the tap`); continue }
            if (asked.length !== 1 || !to.test(asked[0])) fail(`${name}: the tap asked ${asked.join(' and ')}`)
            if (!(await frame.evaluate((f) => document.activeElement === f))) fail(`${name}: the focus is not in what was opened`)
            if (!(await frame.getAttribute('title'))) fail(`${name}: what was opened has no name`)
            const after = (await one.boundingBox())!.height, size = (await frame.boundingBox())!
            if (!folded && Math.abs(after - before) > 1) fail(`${name}: the page moved by ${Math.round(after - before)} px after the tap`)
            if (size.height > 844 || size.width < 200) fail(`${name}: what was opened is ${Math.round(size.width)} × ${Math.round(size.height)} px`)
          }
          if (!(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))) fail(`${path} @${width}: the page is wider than the screen once all is open`)
        }

        // A piece from all sides: its other photographs wait for the tap. Sideways turns it, and up and down goes on scrolling the page.
        const fetched = new Set<string>(); page.on('request', (r) => { const m = decodeURIComponent(r.url()).match(/elsewhere-side-(\d+)/); if (m) fetched.add(m[1]) })
        await page.goto(base + RING, { waitUntil: 'load' }); await page.waitForTimeout(600)
        const stop = page.locator('.sides'), track = page.locator('.gallery-track')
        await track.evaluate((t) => t.scrollTo({ left: [...t.children].findIndex((c) => c.matches('.sides')) * t.clientWidth, behavior: 'instant' })); await page.waitForTimeout(500)
        if (fetched.size > 1) fail(`${RING} @${width}: ${fetched.size} sides are loaded before anybody turns the piece`)
        const button = stop.getByRole('button', { name: 'Turn the piece' }), box = await button.boundingBox()
        if (!box || box.height < 44) { fail(`${RING} @${width}: there is no button that turns the piece`); await ctx.close(); continue }
        if (width < 1024) await button.tap(); else await button.click()
        const slider = stop.locator('input[type=range]'), says = () => slider.getAttribute('aria-valuetext')
        if (!(await until(async () => (await slider.count()) === 1 && fetched.size === SIDES, 10000, 200))) { fail(`${RING} @${width}: of ${SIDES} sides ${fetched.size} came after the tap`); await ctx.close(); continue }
        if ((await says()) !== `View 1 of ${SIDES}`) fail(`${RING} @${width}: it begins with “${await says()}”`)
        await page.keyboard.press('ArrowRight'); if ((await says()) !== `View 2 of ${SIDES}`) fail(`${RING} @${width}: the arrow key leads to “${await says()}”`)
        await stop.locator('canvas').evaluate((c) => c.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(300)
        const stage = (await stop.locator('canvas').boundingBox())!, x = stage.x + stage.width / 2, y = stage.y + stage.height / 2, drawn = () => stop.locator('canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL().length)
        const first = await drawn()
        if (width < 1024) {
          const cdp = await ctx.newCDPSession(page), drag = async (dx: number, dy: number) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i < 11; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }] }); await page.waitForTimeout(16) } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(500) }
          const place = await track.evaluate((t) => t.scrollLeft)
          await drag(-stage.width / 3, 4)
          const turned = await says(); if (turned === `View 2 of ${SIDES}`) fail(`${RING} @${width}: a finger does not turn the piece`)
          if (Math.abs((await track.evaluate((t) => t.scrollLeft)) - place) > 1) fail(`${RING} @${width}: a finger that turns the piece also swipes the gallery`)
          const top = await page.evaluate(() => scrollY); await drag(4, -160)
          if ((await page.evaluate(() => scrollY)) <= top) fail(`${RING} @${width}: on the piece a finger cannot scroll the page`)
          if ((await says()) !== turned) fail(`${RING} @${width}: a finger that scrolls the page also turns the piece`)
        } else {
          await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - stage.width / 3, y, { steps: 8 }); await page.mouse.up()
          if ((await says()) === `View 2 of ${SIDES}`) fail(`${RING} @${width}: the mouse does not turn the piece`)
        }
        if ((await drawn()) === first) fail(`${RING} @${width}: the picture stays the same while the piece turns`)
        await stop.getByRole('button', { name: 'Done' }).click()
        if (!(await until(async () => button.evaluate((b) => document.activeElement === b), 3000, 100))) fail(`${RING} @${width}: after “Done” the focus is lost`)
        if (width < 1024) {
          // Two fingers enlarge the page. Neither of them turns the piece, which would leap between the two. This comes last, because the page stays enlarged.
          await button.click(); await stop.locator('canvas[data-there]').waitFor()
          await stop.locator('canvas').evaluate((c) => c.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(300)
          const here = (await stop.locator('canvas').boundingBox())!, mid = { x: here.x + here.width / 2, y: here.y + here.height / 2 }, was = await says(), cdp = await ctx.newCDPSession(page)
          const two = (type: 'touchStart' | 'touchMove' | 'touchEnd', apart?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: apart ? [{ x: mid.x - apart, y: mid.y, id: 1 }, { x: mid.x + apart, y: mid.y, id: 2 }] : [] })
          await two('touchStart', 20); for (let i = 1; i < 16; i++) { await two('touchMove', 20 + i * 4); await page.waitForTimeout(16) }
          await two('touchEnd'); await page.waitForTimeout(300)
          if ((await says()) !== was) fail(`${RING} @${width}: two fingers turn the piece from “${was}” to “${await says()}”`)
          if (width < 768 && (await page.evaluate(() => visualViewport!.scale)) < 1.2) fail(`${RING} @${width}: two fingers on the piece do not enlarge the page`)
        }
        if (errors.length) fail(`@${width}: ${errors.slice(0, 2).join(' | ')}`)
        await ctx.close()
      }

      // With everything at twice its size a phone has about 200 px. Each button lies whole in its film, and where no film can be played stands only its still.
      const small = await (await browser.newContext({ viewport: { width: 200, height: 400 } })).newPage()
      await small.goto(base + NARROW, { waitUntil: 'load' })
      const cut = await small.evaluate(() => {
        const box = (e: Element) => e.getBoundingClientRect(), inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1
        return { films: document.querySelectorAll('main .beyond').length, cut: [...document.querySelectorAll('main .beyond .film')].filter((f) => !inside(box(f.querySelector('b')!), box(f))).length, wrong: document.querySelectorAll('main :is(.compare, .cert) .beyond').length, past: [...document.querySelectorAll('main .cert a')].filter((a) => box(a).right > box(a.closest('.wrap')!).right - 1).length }
      })
      if (JSON.stringify(cut) !== '{"films":4,"cut":0,"wrong":0,"past":0}') fail(`${NARROW} @200: ${cut.films} films of 4, ${cut.cut} with a button that is cut off, ${cut.wrong} where nobody can press it, ${cut.past} links past the edge`)

      await templatesInWebKit(base, PATHS, null, shared, fail, note, byTap(base, PAGE, BOUTIQUE, RING))

      // Without script every film and every map is a link to where it lies, and the piece is a photograph without a button.
      const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })).newPage()
      await plain.goto(base + PAGE)
      const links = await plain.locator('main .beyond a').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))
      if (links.length !== 7 || !links[0].startsWith('https://www.youtube.com/watch') || links[1] !== VIMEO || links.some((l) => !/^https:\/\/(www\.youtube\.com|vimeo\.com|www\.google\.com\/maps)/.test(l))) fail(`Without script the films and maps lead to ${links.join(', ')}`)
      if (await plain.locator('iframe').count()) fail('Without script something of another website stands on the page')
      await plain.goto(base + RING)
      if ((await plain.locator('.sides img').count()) !== 1 || (await plain.locator('.sides button').count())) fail('Without script the piece from all sides is no photograph, or has a button that does nothing')

      // The certificate: where the laboratory confirms it, and the paper, for everybody, as long as the tick stands.
      const html = await (await fetch(base + RING)).text(), door = `/api/documents/${open}/certificate`
      if (!html.includes('reportno=2141438171')) fail('The piece does not lead to the page of GIA that confirms its number')
      if (!html.includes(`href="${door}"`)) fail('The piece does not lead to its paper')
      const r = await fetch(base + door), bytes = Buffer.from(await r.arrayBuffer())
      if (r.status !== 200 || !r.headers.get('content-type')?.startsWith('application/pdf') || !bytes.equals(paper('elsewhere-open'))) fail(`The paper that visitors may open answers ${r.status}, ${r.headers.get('content-type')}, ${bytes.length} bytes`)
      if (!/noindex/.test(r.headers.get('x-robots-tag') ?? '')) fail('Search engines may keep the paper of a certificate')
      const shut = await fetch(`${base}/api/documents/${closed}/certificate`)
      if (shut.status !== 404 || (await (await fetch(base + PAGE)).text()).includes(`/api/documents/${closed}`)) fail(`A paper without the tick answers a visitor with ${shut.status}`)
      if ((await fetch(`${base}/api/documents/${open}`)).ok) fail('A visitor can read what the house has written down about the paper')
      await fetch(`${base}/api/documents/${open}`, { method: 'PATCH', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ visitorsMayOpen: false }) })
      if ((await fetch(base + door)).status !== 404) fail('The tick is gone, and the paper still opens')
      if (!(await until(async () => !(await (await fetch(base + RING)).text()).includes(door), 15000, 500))) fail('The tick is gone, and the piece still leads to the paper')
      await fetch(`${base}/api/documents/${open}`, { method: 'PATCH', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ visitorsMayOpen: true }) })
      if (!(await until(async () => (await (await fetch(base + RING)).text()).includes(door), 15000, 500))) fail('The tick is back, and the piece does not lead to the paper')
      note(`${PATHS.length} pages at 320, 390, 768 and 1280 px. Two films, two galleries of them and two maps asked nobody before the tap, and only the right address after it. A piece of ${SIDES} sides turned by finger, mouse and keyboard. A certificate opened while its tick stood.`)
    } finally { await browser.close() }
  })
  await filled('filled-elsewhere', 'Links, words, data, pictures and headers of every page once more, with films of other websites, maps and certificates', base, admin, made.length)
  const order = ['pages', 'pieces', 'boutiques', 'media', 'documents']
  for (const [collection, id] of made.reverse().sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))) await remove(collection, id)
}
