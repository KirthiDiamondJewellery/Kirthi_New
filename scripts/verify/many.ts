import fs from 'node:fs'
import type { Browser, Locator } from '@playwright/test'
import pg from 'pg'
import { PER_PAGE } from '../../src/lib/addresses'
import { ratesFrom22 } from '../../src/lib/goldRate'
import { indiaDate } from '../../src/lib/india'
import { kindKey } from '../../src/lib/kinds'
import { inr, priceOf } from '../../src/lib/pricing'
import { check, openChromium, sleep, until } from './lib'
import { whole } from './pictures'
import { workbench } from './templates'

const HUES = [200, 28, 60, 340, 120, 280], ALL = 200, DRAFTS = 40, PAGES = Math.ceil(ALL / PER_PAGE.pieces), REFUSED = 17, KEPT = 23, SCREENS = 'verify-report/screens'
/** In ms: how long one press of a button in the admin may work, how long until a change stands on the site, and how long until a screen shows what was asked for. The host stops everything after five minutes, and nobody waits that long. */
const PATIENCE = 20_000, SECONDS = 10_000, SOON = 15_000
const pad = (n: number) => String(n).padStart(3, '0')
/** REFUSED: the draft that cannot be published. KEPT: the only one of the drafts that lies in a showcase. All others are made to order, and only such pieces are taken down from the list: of a single one it has to be said whether it was sold. */
/** Names as people give them: a letter, a whole sentence, one word without an end, and some of them given twice. */
const nameOf = (n: number) => (n % 25 === 0 ? 'Solitaire ring' : n % 40 === 7 && n !== 187 ? 'A' : n % 33 === 5 ? `A ring for the day the family comes together, with nine stones from three generations, number ${n}` : n === 199 ? 'Kadakkanaazhikkallumaalayodukoodiyamothiram' : `Ring ${n}`)
type Entered = { name: string; slug: string; reference: string; category: string; shortDescription?: string; images: { image: number; role: string }[]; metal: string; purity: string; availability: string; sellingMode: string; sortOrder?: number; featured: boolean; createdAt?: string; price?: number; priceAgain?: number; goldWeight?: number; goldPurity?: '18kt'; diamondValue?: number; labour?: number; _status: string }
type Piece = Entered & { id: number; createdAt: string }
/**
 * Some are sold, some follow the gold rate, some have a price of their own and some none. The first thirty stand in an order the
 * house has given them, three with each number. Sixty were entered at one moment, as a list is, and bear an earlier day than those
 * before them: else the order in which they were last saved would be the same, and nobody would notice that it is the wrong one.
 */
const pieceOf = (n: number, photographs: number[]): Entered => ({
  name: nameOf(n), slug: `many-${pad(n)}`, reference: `KM-${pad(n)}`, category: n % 8 === 0 ? 'Earrings' : n % 8 === 4 ? 'pendants' : n % 2 ? 'Ring' : 'rings ', shortDescription: n % 4 ? `Piece ${n} of the verification run.` : undefined, images: [{ image: photographs[n % photographs.length], role: 'hero' }], metal: 'Gold', purity: '18kt',
  availability: n % 10 === 3 ? 'sold' : n % 10 === 6 ? 'made-to-order' : 'available', sellingMode: n % 24 === 21 ? 'enquire' : 'buy', sortOrder: n <= 30 ? Math.ceil(n / 3) : undefined, featured: n % 50 === 0, ...(n > 100 && n <= 160 && { createdAt: '2026-01-01T06:00:00.000Z' }),
  ...(n % 3 === 0 ? { goldWeight: 1 + n / 10, goldPurity: '18kt', diamondValue: n * 1000, labour: 5000 } : n % 3 === 1 ? { price: 10000 + n * 100, priceAgain: 10000 + n * 100 } : {}), _status: 'published',
})

/** The order of the house: first those with a number, the lowest first, then the newest, and of those entered at one moment the last. */
const inOrder = (all: Piece[]) => [...all].sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id)
const several = async <T, R>(list: T[], fn: (one: T) => Promise<R>, beside = 4) => { const out: R[] = [], todo = list.map((one, i) => [one, i] as const); await Promise.all(Array.from({ length: beside }, async () => { for (let next = todo.shift(); next; next = todo.shift()) out[next[1]] = await fn(next[0]) })); return out }
export const few = (list: string[]) => `${list.slice(0, 3).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}`

export async function manyPieces(base: string, admin: { email: string; password: string }, env: Record<string, string>) {
  await check('many-pieces', 'Two hundred pieces: every page of the Boutique, the lists for search engines, the time each takes, the gold rate, and the admin', async ({ fail, note }) => {
    const { auth, upload } = await workbench(base, admin), made: [string, number][] = [], pieces: Piece[] = [], begun = Date.now(), since = () => `${((Date.now() - begun) / 1000).toFixed(0)} s`
    fs.mkdirSync(SCREENS, { recursive: true })
    const send = async (method: string, path: string, data: unknown) => { const t = Date.now(), r = await fetch(base + path, { method, headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) }), said = await r.json(); if (!r.ok) throw new Error(`${method} ${path} was answered ${r.status}: ${JSON.stringify(said).slice(0, 300)}`); if (Date.now() - t > PATIENCE) fail(`${method} ${path} took ${((Date.now() - t) / 1000).toFixed(0)} s`); return said }
    const need = async <T extends object>(collection: string, data: T) => { const { doc } = await send('POST', '/api/' + collection, data) as { doc: { id: number; createdAt: string } }; made.push([collection, doc.id]); return { ...data, id: doc.id, createdAt: doc.createdAt } as T & { id: number; createdAt: string } }
    /** A piece as somebody enters it. That one is sold is said afterwards, with the button. */
    const enter = async (data: Entered) => {
      const sold = data.availability === 'sold', doc = await need('pieces', sold ? { ...data, availability: 'available' } : data)
      if (!sold) return doc
      const form = new FormData(); form.append('do', 'sold')
      const { to, says } = await (await fetch(`${base}/api/pieces/${doc.id}/now`, { method: 'POST', headers: { ...auth, accept: 'application/json' }, body: form })).json() as { to?: string; says?: string }
      if (!/[?&]said=sold\b/.test(to ?? '')) fail(`${data.slug} cannot be sold in the boutique: ${says ?? to ?? 'no answer'}`)
      return { ...doc, availability: 'sold' }
    }
    const get = async (path: string) => { const t = performance.now(), r = await fetch(base + path), body = (await r.text()).replaceAll('<!-- -->', ''); return { ms: performance.now() - t, status: r.status, kept: r.headers.get('x-nextjs-cache') === 'HIT', body } }
    const main = (html: string) => html.split('<main')[1]?.split('</main>')[0] ?? ''
    /** The pieces a page shows, in its order, each once. */
    const shown = (html: string) => [...new Set([...main(html).matchAll(/href="\/shop\/((?:many|waiting)-\d+)"/g)].map((m) => m[1]))]
    /** Whether what stands at a piece in a list is its own: its name, the line beneath it, and its picture. All of them could belong to the one before it, and the addresses would still be right. */
    const strange = new Map<string, string>()
    const owns = (path: string, html: string) => {
      const tiles = [...main(html).matchAll(/<a class="tile" href="\/shop\/(many-\d+)">(.*?)<\/a>/g)]
      for (const [, slug, inside] of tiles) {
        const p = pieces.find((x) => x.slug === slug)!, part = (what: RegExp) => decodeURIComponent(inside.match(what)?.[1] ?? 'nothing').replace(/\s+/g, ' ').trim()
        const says = [part(/<h3[^>]*>(.*?)<\/h3>/), part(/<p class="meta">(.*?)<\/p>/), part(/<img[^>]* src="[^"]*file%2F(many-\d+)/)].join(', '), want = `${p.name}, Ref. ${p.reference}, ${p.availability.replaceAll('-', ' ')}, many-${HUES[Number(slug.slice(5)) % HUES.length]}`
        if (says !== want && !strange.has(path)) strange.set(path, `${path} says “${says}” of a piece, and it is “${want}”`)
      }
      if (tiles.length !== shown(html).length) strange.set(path, `${path} shows ${shown(html).length} pieces, and only ${tiles.length} of them with a name and a picture`)
    }
    /** How long each page takes when it is made anew, which happens at once after the last change and once more five seconds later. The faster of the two counts. */
    const measured = async (paths: string[]) => {
      const best: Record<string, number> = {}, last = Date.now()
      for (const wait of [0, 5400]) { await sleep(Math.max(0, wait - (Date.now() - last))); for (const p of paths) { const { ms, kept, status } = await get(p); if (status !== 200) fail(`${p} is answered ${status}`); if (!kept) best[p] = Math.min(best[p] ?? Infinity, ms) } }
      return best
    }
    const rate = await (await fetch(base + '/api/globals/gold-rate', { headers: auth })).json() as { rate22?: number; rateDate?: string; keepDays?: number; automatic?: boolean }
    try {
      const photographs = await several([[1200, 1500], [1200, 1500], [1500, 1200], [1200, 1500], [1000, 1500], [1200, 1200]].map((size, i) => [HUES[i], ...size]), async ([hue, w, h]) => { const id = await upload(`many-${hue}.jpg`, hue, { alt: 'A test picture' }, w, h); made.push(['media', id]); return id })
      pieces.push(...(await several(Array.from({ length: 9 }, (_, i) => i + 1), (n) => enter(pieceOf(n, photographs)))))
      // One of each for the wide screen and one for the phone.
      const collections = await several([1, 2], (n) => need('collections', { name: `Collection ${n} of the many`, slug: `many-collection-${n}`, pieces: pieces.slice(0, 5).map((p) => p.id), _status: 'published' }))
      const chosen = await several([1, 2], (n) => need('pages', { title: `Chosen of many ${n}`, slug: `many-chosen-${n}`, layout: [{ blockType: 'pieceSelection', heading: 'Chosen', mode: 'manual', pieces: [pieces[0].id] }], _status: 'published' }))
      await need('pages', { title: 'The latest of many', slug: 'many-latest', layout: [{ blockType: 'pieceSelection', heading: 'The latest', mode: 'latest', limit: 6 }, { blockType: 'pieceSelection', heading: 'Featured', mode: 'featured', limit: 6 }], _status: 'published' })
      const paths = ['/shop', '/shop/many-009', '/shop/collections/many-collection-1', '/many-latest', '/sitemap.xml', '/site-index', '/llms.txt', '/'], nine = await measured(paths)

      pieces.push(...(await several(Array.from({ length: ALL - 9 }, (_, i) => i + 10), (n) => enter(pieceOf(n, photographs)))))
      // One after the other: the list in the admin begins with the newest, and of two that were made at once nobody knows which that is.
      await several(Array.from({ length: DRAFTS }, (_, i) => i + 1), (n) => need('pieces', { ...pieceOf(n, photographs), name: `Waiting ${pad(n)}`, slug: `waiting-${pad(n)}`, reference: `KW-${pad(n)}`, availability: n === KEPT ? 'available' : 'made-to-order', sortOrder: undefined, createdAt: undefined, ...(n === REFUSED ? { shortDescription: 'A ring of [weight] g.' } : {}), _status: 'draft' }), 1)
      const hundred = Array.from({ length: 120 }, (_, i) => pieces[(i * 7) % ALL]), house = inOrder(pieces).map((p) => p.slug)
      for (const c of collections) await send('PATCH', `/api/collections/${c.id}`, { pieces: hundred.map((p) => p.id), _status: 'published' })
      const many = await measured([...paths, '/shop/page/2', `/shop/page/${PAGES}`, '/shop/kinds/rings', '/shop/ready'])
      // 1. How long a page takes. A question that is asked once for every piece shows here first. What a slow machine adds is not counted: three pages of a piece take longer on it as well.
      // So one question for each of the 24 pieces on one page of the Boutique stays unseen: it adds some 60 ms, and the same page varies by as much. For each of the 120 of a collection it is noticed.
      const much = Math.max(150, 3 * (nine['/shop/many-009'] ?? 0))
      for (const [path, ms] of Object.entries(many)) {
        const before = nine[path] ?? nine['/shop']
        if (ms > 2000) fail(`${path} takes ${ms.toFixed(0)} ms to be made with ${ALL} pieces, and two seconds are allowed`)
        else if (ms > 3 * before && ms - before > much) fail(`${path} takes ${ms.toFixed(0)} ms to be made with ${ALL} pieces and ${before.toFixed(0)} ms with nine: something is asked once for every piece`)
      }
      note(`Made anew with nine pieces and with ${ALL}: ${Object.entries(many).map(([p, ms]) => `${p} ${nine[p] ? `${nine[p].toFixed(0)} and ` : ''}${ms.toFixed(0)} ms`).join(', ')}.`)

      // 2. The pages of the Boutique, one after another.
      const onPages: string[] = [], named: string[] = [], told: string[] = [], led: string[] = []
      for (let n = 1; n <= PAGES; n++) {
        const { status, body } = await get(n === 1 ? '/shop' : `/shop/page/${n}`), here = shown(body)
        onPages.push(...here); owns(n === 1 ? '/shop' : `/shop/page/${n}`, body)
        // The way from page to page, as somebody goes it who reads one after the other.
        const ways = ['prev', 'next'].map((rel) => main(body).match(/<a [^>]*>/g)?.find((a) => a.includes(`rel="${rel}"`))?.match(/href="([^"]*)"/)?.[1]), to = [n - 1, n + 1].map((m) => (m < 1 || m > PAGES ? undefined : m === 1 ? '/shop' : `/shop/page/${m}`))
        if (ways.join() !== to.join()) led.push(`from page ${n} “Previous page” leads to ${ways[0] ?? 'nothing'} and “Next page” to ${ways[1] ?? 'nothing'}`)
        if (status !== 200) fail(`Page ${n} of the Boutique is answered ${status}`)
        const says = body.match(/Page \d+ of \d+/)?.[0]
        if (says !== `Page ${n} of ${PAGES}`) named.push(`page ${n} says “${says ?? 'nothing'}”`)
        const listed = [...(body.match(/"@type":"ItemList".*?<\/script>/)?.[0] ?? '').matchAll(/\/shop\/((?:many|waiting)-\d+)"/g)].map((m) => m[1])
        if (listed.join() !== here.join()) told.push(`page ${n} shows ${here.length} and tells of ${listed.length}${listed.length === here.length ? ' others, or in another order' : ''}`)
      }
      if (named.length) fail(`The pages of the Boutique do not say which of the ${PAGES} they are: ${few(named)}`)
      if (led.length) fail(`The pages of the Boutique do not lead from one to the next: ${few(led)}`)
      if (told.length) fail(`The pages of the Boutique do not tell search engines of the pieces they show: ${few(told)}`)
      const twice = onPages.filter((s, i) => onPages.indexOf(s) !== i), nowhere = house.filter((s) => !onPages.includes(s)), first = onPages.findIndex((s, i) => s !== house[i])
      if (twice.length) fail(`${twice.length} pieces stand on two pages of the Boutique: ${few(twice)}`)
      if (nowhere.length) fail(`${nowhere.length} pieces stand on no page of the Boutique: ${few(nowhere)}`)
      else if (first >= 0) fail(`The pieces do not stand in the order of the house: at place ${first + 1} stands ${onPages[first]}, and ${house[first]} belongs there`)
      const after = await get(`/shop/page/${PAGES + 1}`)
      if (after.status !== 404 || !after.body.includes('This page is not here')) fail(`The page after the last page of the Boutique is answered ${after.status}, and not with a clear “not here”`)
      // The pages of each kind hold the same pieces as the whole list, in the same order, and the sheet says how many.
      const front = (await get('/shop')).body, sheet = front.slice(front.indexOf('id="kinds"'), front.indexOf('</dialog>', front.indexOf('id="kinds"')))
      for (const [name, path, of] of [['Rings', '/shop/kinds/rings', (p: Piece) => kindKey(p.category) === 'ring'], ['Earrings', '/shop/kinds/earrings', (p: Piece) => p.category === 'Earrings'], ['Pendants', '/shop/kinds/pendants', (p: Piece) => p.category === 'pendants'], ['Ready to take home', '/shop/ready', (p: Piece) => p.availability === 'available']] as const) {
        const want = inOrder(pieces.filter(of)).map((p) => p.slug), last = Math.ceil(want.length / PER_PAGE.pieces), here: string[] = []
        for (let n = 1; n <= last; n++) { const { status, body } = await get(n === 1 ? path : `${path}/page/${n}`); if (status !== 200) fail(`Page ${n} of ${path} is answered ${status}`); here.push(...shown(body)); owns(`${path}, page ${n}`, body) }
        if (here.join() !== want.join()) fail(`${path} shows ${here.length} pieces and should show ${want.length}${here.length === want.length ? ', and they stand in another order' : ''}`)
        if (!new RegExp(`href="${path}"[^>]*><span>${name}</span> <span class="count">${want.length}<`).test(sheet)) fail(`The sheet with the kinds does not lead to ${path} with the number ${want.length}`)
        const beyond = await get(`${path}/page/${last + 1}`); if (beyond.status !== 404) fail(`The page after the last page of ${path} is answered ${beyond.status}`)
      }
      const counted = front.match(/<a [^>]*href="\/shop\/collections\/many-collection-1".*?<\/a>/)?.[0] ?? ''
      if (!new RegExp(`\\b${hundred.length}\\spieces<`).test(counted)) fail(`The Boutique does not say that a collection has ${hundred.length} pieces. It says: ${counted.replace(/<[^>]*>/g, ' ').trim() || 'nothing'}`)
      const collection = (await get('/shop/collections/many-collection-1')).body, inCollection = shown(collection), wanted = hundred.map((p) => p.slug)
      if (inCollection.join() !== wanted.join()) fail(`The collection of ${wanted.length} shows ${inCollection.length} pieces${inCollection.length === wanted.length ? ', and not in the order they were chosen in' : ''}`)
      owns('The collection', collection)
      const [, ofLatest = '', ofFeatured = ''] = main((await get('/many-latest')).body).split('data-block="pieceSelection"').map((part, i) => (i ? `<main${part}` : '')), latest = shown(ofLatest), newest = [...pieces].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 6).map((p) => p.slug)
      if (latest.join() !== newest.join()) fail(`A section that shows the latest shows ${few(latest) || 'nothing'}, and the latest are ${few(newest)}`)
      const featured = shown(ofFeatured), chosenOnes = inOrder(pieces.filter((p) => p.featured)).map((p) => p.slug)
      if (featured.join() !== chosenOnes.join()) fail(`A section that shows the featured ones shows ${few(featured) || 'nothing'}, and ${few(chosenOnes)} are featured`)
      owns('A section', ofLatest + ofFeatured)
      if (strange.size) fail(`What stands at a piece in a list belongs to another, or is not true: ${few([...strange.values()])}`)

      // 3. The lists for search engines and for the site itself: whole, and silent about what is not published.
      for (const [path, what, form] of [['/sitemap.xml', 'The sitemap', (s: string) => `/shop/${s}</loc>`], ['/site-index', 'The list of all addresses', (s: string) => `"/shop/${s}"`], ['/llms.txt', 'The summary for assistants', (s: string) => `/shop/${s})`]] as const) {
        const { body } = await get(path), missing = house.filter((s) => !body.includes(form(s)))
        if (missing.length) fail(`${what} forgets ${missing.length} of ${ALL} pieces: ${few(missing)}`)
        if (/waiting-\d/i.test(body)) fail(`${what} names a piece that is not published: ${body.match(/waiting-\d+/i)![0]}`)
        const further = [...body.matchAll(/\/shop\/page\/(\d+)<\/loc>/g)].map((m) => Number(m[1])).sort((a, b) => a - b), there = Array.from({ length: PAGES - 1 }, (_, i) => i + 2)
        if (path === '/sitemap.xml' && further.join() !== there.join()) fail(`The sitemap names the further pages ${further.join(', ') || 'of nothing'} of the Boutique, and there are ${there.join(', ')}`)
      }

      const browser = await openChromium()
      // 4. What a visitor sees.
      const seen = Promise.all([390, 1440].map(async (width) => {
        const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1 }), page = await context.newPage()
        for (const [name, path] of [['first', '/shop'], ['last', `/shop/page/${PAGES}`], ['kind', '/shop/kinds/rings'], ['after', `/shop/page/${PAGES + 1}`], ['latest', '/many-latest'], ['collection', '/shop/collections/many-collection-1']]) {
          await page.goto(base + path, { waitUntil: 'load' })
          const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) fail(`${path} at ${width} px is ${wide} px wider than the screen`)
          await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 1400) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 40)) } scrollTo({ top: 0, behavior: 'instant' }) })
          const come = await until(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('main img')].every((i) => i.complete && i.naturalWidth)), SOON, 200)
          if (!come) fail(`${path} at ${width} px: pictures do not come`)
          fs.writeFileSync(`${SCREENS}/many-${name}-${width}.png`, await whole(page))
        }
        await context.close()
      }))
      // 5. A new gold rate, and every price that follows it. Nothing else is published meanwhile: that would make every page new, and hide a price that stays behind.
      const priced = (async () => {
        const took: string[] = []
        for (const rate22 of [11615, 11700]) {
          await send('POST', '/api/globals/gold-rate', { rate22, rateDate: `${indiaDate(new Date())}T00:00:00.000Z`, keepDays: 3, automatic: false })
          const saved = Date.now(), follow = pieces.filter((p) => p.goldWeight && p.availability !== 'sold'), wrong: string[] = []
          // When a dozen are wrong, nobody waits any longer for the others.
          await several(follow, async (p) => {
            const { total } = priceOf(p, ratesFrom22(rate22), 3)!, want = [inr(total), inr(total), String(total)].join(', '); let says = ''
            // It stands there three times: large, at the end of the list that explains it, and in what search engines are told.
            const right = await until(async () => { const { body } = await get('/shop/' + p.slug); says = [/<p class="price"[^>]*>([^<]*)/, /<tr class="sum">.*?<td>([^<]*)/, /"price":([\d.]+)/].map((at) => body.match(at)?.[1].trim() ?? 'nothing').join(', '); return says === want }, wrong.length < 12 ? SECONDS : 0, 300)
            if (!right) wrong.push(`${p.slug} says ${says} and should say ${want}`)
          }, 6)
          if (wrong.length) fail(`${SECONDS / 1000} s after a new gold rate ${wrong.length} of ${follow.length} prices are not right: ${few(wrong)}`)
          took.push(`${follow.length} prices, all of them read ${((Date.now() - saved) / 1000).toFixed(1)} s after a rate of ${rate22}`)
        }
        for (const p of pieces.filter((x) => x.price).slice(0, 5)) { const { body } = await get('/shop/' + p.slug); if (p.availability !== 'sold' && !body.includes(inr(p.price!))) fail(`/shop/${p.slug} no longer shows its own price, ${inr(p.price!)}, after a new gold rate`) }
        note(`Right were ${took.join(', ')}.`)
      })()
      // 6. The admin, on a wide screen and on a phone. It publishes only when the prices are done, and changes the Boutique only when the visitor is done too.
      const quiet = Promise.all([seen, priced])
      await Promise.all([quiet, adminOfMany(browser, base, auth, { fail, note, priced, quiet, collections: collections.map((c) => c.id), chosen: chosen.map((c) => c.id) })])
    } finally {
      // While there is an order its piece cannot be deleted. In this database nobody has to keep them for years.
      const db = new pg.Client({ connectionString: env.DATABASE_URL }), ids = made.flatMap(([c, id]) => (c === 'pieces' ? [id] : []))
      await db.connect()
      try { await db.query('DELETE FROM order_events WHERE order_id IN (SELECT id FROM orders WHERE piece_id = ANY($1))', [ids]); await db.query('DELETE FROM orders WHERE piece_id = ANY($1)', [ids]) } finally { await db.end() }
      for (const kind of ['pages', 'collections', 'pieces', 'media']) await several(made.filter(([c]) => c === kind), async ([c, id]) => { const r = await fetch(`${base}/api/${c}/${id}?trash=true`, { method: 'DELETE', headers: auth }); if (!r.ok) fail(`An entry of ${c} could not be taken away again: ${r.status} ${(await r.text()).slice(0, 200)}`) })
      await fetch(base + '/api/globals/gold-rate', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ rate22: rate.rate22 ?? null, rateDate: rate.rateDate ?? null, keepDays: rate.keepDays, automatic: rate.automatic ?? false, sure: true }) })
      if (!(await until(async () => (await get('/shop')).body.includes('data-empty="boutique"'), PATIENCE, 500))) fail('After everything was taken away the Boutique is not empty')
    }
    note(`All of it took ${since()}.`)
  }, 10 * 60_000)
}

type Many = { fail: (m: string) => void; note: (m: string) => void; priced: Promise<unknown>; quiet: Promise<unknown>; collections: number[]; chosen: number[] }
/** What somebody of the house does with two hundred pieces and forty drafts, on a wide screen and on a phone. */
async function adminOfMany(browser: Browser, base: string, auth: { authorization: string }, { fail, note, priced, quiet, collections, chosen }: Many) {
  const published = async () => ((await (await fetch(`${base}/api/pieces?where[and][0][slug][like]=waiting&where[and][1][_status][equals]=published&limit=100&depth=0`, { headers: auth })).json()) as { docs: { slug: string }[] }).docs.map((d) => d.slug)
  const onSite = async (n: number) => until(async () => (await (await fetch(base + '/shop')).text()).replaceAll('<!-- -->', '').match(new RegExp(`\\b${n}\\spieces\\.`)) !== null, SECONDS, 300)
  // Whoever changes forty at once has the list for himself: the phone waits for the wide screen.
  let free: () => void = () => {}
  const turn = new Promise<void>((r) => { free = r })
  await Promise.all([1280, 390].map(async (width, which) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1, ...(which && { hasTouch: true, isMobile: true }) }), page = await context.newPage(), told = new Set<string>(), say = (m: string) => { if (!told.has(m)) fail(`The admin at ${width} px: ${m}`); told.add(m) }
    page.setDefaultTimeout(30_000)
    await context.addCookies([{ name: 'payload-token', value: auth.authorization.replace(/^JWT /, ''), url: base }])
    await context.route((u) => /^https?:$/.test(u.protocol) && !['localhost', '127.0.0.1', new URL(base).hostname].includes(u.hostname), (r) => r.abort())
    let n = 0
    const shot = async (name: string) => { fs.writeFileSync(`${SCREENS}/many-admin-${width}-${String(++n).padStart(2, '0')}-${name}.png`, await page.screenshot()) }
    /** One thing somebody does. When it cannot be done, that is said, and the next is tried. */
    const step = async (what: string, fn: () => Promise<unknown>) => { try { await fn() } catch (e) { say(`${what} cannot be done: ${(e as Error).message.split('\n').slice(0, 3).join(' ').slice(0, 260)}`); await shot('stopped').catch(() => {}) } }
    const row = page.locator('.table tbody tr'), names = () => page.locator('.table tbody tr .cell-name').allInnerTexts(), of = () => page.locator('.page-controls__page-info, .collection-list__page-info').first().innerText().catch(() => '')
    const settles = async (want: (names: string[]) => boolean, what: string) => { let last: string[] = []; if (!(await until(async () => { last = await names(); return want(last) }, SOON, 150))) say(`${what}. It shows ${few(last) || 'nothing'}`) }
    const list = async (query = '', path = '') => { await page.goto(`${base}/admin/collections/pieces${path}${query}`); await row.first().waitFor(); await sleep(300); const is = await page.evaluate(() => Math.max(innerWidth, document.documentElement.scrollWidth)); if (is > width) say(`the list of pieces is ${is} px wide, and the screen is not`) }
    let asked = 0
    page.on('request', (r) => { if (/^(PATCH|DELETE|POST)$/.test(r.method()) && /\/api\/pieces\b/.test(r.url())) asked++ })
    /** Pressed, asked, confirmed twice by an impatient hand. While it works, the button says so, and it goes out once; at the end a notice says what has become of it. */
    const atOnce = async (name: string, press: Locator, says: RegExp[]) => {
      await press.click()
      const confirm = page.locator('#confirm-action').last(); await confirm.waitFor(); await sleep(350); await shot(`${name}-asks`)
      const label = await confirm.innerText()
      await confirm.evaluate((b: HTMLButtonElement) => { const seen: string[] = []; (window as unknown as { while: string[] }).while = seen; new MutationObserver(() => { if (b.isConnected) seen.push(b.innerText) }).observe(b, { childList: true, subtree: true, characterData: true }) })
      asked = 0
      const t = Date.now(); await confirm.dblclick(); await sleep(120); await shot(`${name}-works`)
      const notices = page.locator('.payload-toast-item'), all = () => notices.allInnerTexts().then((x) => x.join(' ').replace(/\s+/g, ' '))
      // A notice goes away by itself: what it said is kept.
      let said = ''
      await until(async () => { const now = await all(); if (said && !now) return true; said = now; return says.every((s) => s.test(said)) }, PATIENCE, 150)
      if (!says.every((s) => s.test(said))) say(`after “${name}” for ${DRAFTS} pieces at once the notice says “${said || 'nothing'}”, and not ${says.join(' and ')}`)
      const took = Date.now() - t, seen = await page.evaluate(() => (window as unknown as { while: string[] }).while ?? [])
      if (!seen.some((words) => words !== label)) say(`while “${name}” works, its button does not say so`)
      if (asked !== 1) say(`“${name}”, confirmed with two quick presses, goes out ${asked} times`)
      await sleep(600); await shot(`${name}-answer`)
      return took
    }
    await step('the first screen', async () => { await page.goto(base + '/admin'); await page.locator('.kd').waitFor(); const words = (await page.locator('.kd').innerText()).replace(/\s+/g, ' '); if (!words.includes(`Drafts not yet published ${DRAFTS}`)) say(`the first screen does not say that ${DRAFTS} drafts wait: “${words.slice(0, 200)}”`); await shot('first-screen') })
    await step('the list of pieces', async () => {
      await list(); await shot('list'); await settles((x) => x.length === 10 && x[0] === `Waiting ${pad(DRAFTS)}`, 'the list does not begin with the newest piece')
      await page.locator('.paginator button', { hasText: /^2$/ }).first().click(); await page.waitForURL(/page=2/); await settles((x) => x[0] === `Waiting ${pad(DRAFTS - 10)}`, 'its second page does not go on where the first ends'); await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await shot('second-page')
    })
    await step('sorting by name', async () => { await list(); await page.locator('#heading-name .sort-column__asc').click(); await page.waitForURL(/sort=name/); await settles((x) => x.length === 10 && x[0] === 'A' && [...x].sort((a, b) => a.localeCompare(b)).join() === x.join(), 'sorted by name, the list does not begin with A'); await shot('sorted') })
    await step('searching', async () => {
      await list(); await page.locator('#search-filter-input').fill('ring 187'); await settles((x) => x.join() === 'Ring 187', 'a search for the name “ring 187” does not find that piece alone'); await shot('search-name')
      await list(); await page.locator('#search-filter-input').fill('KM-187'); await settles((x) => x.join() === 'Ring 187', 'a search for the reference number KM-187 does not find its piece'); await shot('search-reference')
    })
    await step('filtering by status', async () => {
      await list(); await page.locator('#toggle-list-filters').click(); await page.locator('.where-builder__add-first-filter').click()
      await page.locator('.condition__field input').first().fill('Status'); await page.locator('.rs__option').first().click(); await page.locator('.condition__value .rs__control').first().click(); await page.locator('.rs__option', { hasText: 'Draft' }).first().click()
      if (!(await until(async () => (await page.locator('.paginator, .page-controls').allInnerTexts()).join(' ').includes(`of ${DRAFTS}`), SOON, 150))) say(`a filter for drafts does not leave ${DRAFTS}: “${(await of())}”`); await shot('filter')
    })
    await priced
    await step('choosing piece 187 in a collection of 120', () => choose(`/admin/collections/collections/${collections[which]}`, '#field-pieces', 'collection', `/shop/collections/many-collection-${which + 1}`))
    await step('choosing piece 187 in a section', () => choose(`/admin/collections/pages/${chosen[which]}`, '#field-layout__0__pieces', 'section', `/many-chosen-${which + 1}`))
    /** Types into the box of a relation, takes the one that is offered, publishes, and looks whether that one stands on the site. */
    async function choose(path: string, box: string, name: string, address: string) {
      await page.goto(base + path); if (name === 'section') { await page.locator('#field-layout').waitFor(); await page.locator('#field-layout').scrollIntoViewIfNeeded(); await sleep(300); const shut = page.locator('#layout-row-0 .collapsible__toggle--collapsed'); if (await shut.count()) await shut.first().click() }
      const field = page.locator(box), input = field.locator('input').first(); await field.waitFor(); await field.scrollIntoViewIfNeeded(); await input.click(); await input.fill('ring 187')
      const option = page.locator('.rs__option', { hasText: /^Ring 187$/ }), offered = await until(() => option.count(), SOON, 150); await sleep(300); await shot(`${name}-typed`)
      if (!offered) return say(`piece 187 is not offered when it is looked for in a ${name}`)
      await option.first().click(); await sleep(300); await field.locator('.rs__multi-value').last().scrollIntoViewIfNeeded(); await shot(`${name}-chosen`)
      await page.locator('#action-save').click()
      if (!(await until(async () => (await (await fetch(base + address)).text()).includes('/shop/many-187'), SOON, 300))) say(`piece 187, chosen in a ${name} and published, does not stand on the site: “${(await page.locator('.payload-toast-item').allInnerTexts()).join(' ')}”`)
      await shot(`${name}-published`)
    }

    await (which ? turn : quiet)
    const row0 = page.locator('#select-all').first(), press = (words: RegExp) => page.locator('.list-selection button', { hasText: words }), took: string[] = []
    const ours = `?limit=100&search=waiting`
    await step(`publishing ${DRAFTS} at once`, async () => {
      await list('?limit=10&where[or][0][and][0][_status][equals]=draft'); await row0.click(); await page.locator('#select-all-across-pages').click(); await page.getByText(`${DRAFTS} selected`).first().waitFor(); await shot('all-chosen')
      took.push(`published ${await atOnce('publish', press(/^Publish$/), [new RegExp(`1 out of ${DRAFTS}\\b`), new RegExp(`“Waiting ${pad(REFUSED)}”: This cannot be published yet.*\\[weight\\]`), new RegExp(`${DRAFTS - 1} Pieces`)])} ms`)
      const on = await published(); if (on.length !== DRAFTS - 1 || on.includes(`waiting-${pad(REFUSED)}`)) say(`of ${DRAFTS} drafts published at once, one of which cannot be, ${on.length} are published`)
      if (!(await onSite(ALL + DRAFTS - 1))) say(`${SECONDS / 1000} s after ${DRAFTS - 1} drafts were published at once, the Boutique does not show ${ALL + DRAFTS - 1} pieces`)
      await settles((x) => x.join() === `Waiting ${pad(REFUSED)}`, 'the list of drafts does not leave the refused one alone')
    })
    await step(`taking ${DRAFTS} down at once`, async () => {
      await list(ours); await row0.click(); took.push(`taken down ${await atOnce('unpublish', press(/^Unpublish$/), [/\b1 out of \d+\b/, new RegExp(`“Waiting ${pad(KEPT)}”: Has it been sold\\?`), new RegExp(`\\b${DRAFTS - 2} Pieces successfully`)])} ms`)
      const on = await published(); if (on.join() !== `waiting-${pad(KEPT)}`) say(`after all that are made to order were taken down at once, ${on.length} pieces are still published, and only the one in the showcase should be: ${few(on)}`)
      if (!(await onSite(ALL + 1))) say(`${SECONDS / 1000} s after they were taken down at once, the Boutique does not show ${ALL + 1} pieces`)
      await list(ours); const status = await page.locator('.table tbody tr .cell-_status').allInnerTexts(); if (status.some((s) => /has published version/i.test(s))) say(`a piece that was taken down is called “${status.find((s) => /has/.test(s))}”`)
    })
    await step(`putting ${DRAFTS} into the trash and back`, async () => {
      await list(ours); await row0.click(); took.push(`put into the trash ${await atOnce('trash', page.locator('.delete-documents__toggle'), [new RegExp(`${DRAFTS} Pieces moved to trash`)])} ms`)
      await list('?limit=100', '/trash'); const there = (await names()).length; if (there !== DRAFTS) say(`${there} of ${DRAFTS} pieces are in the trash`); await shot('trash-list')
      if (!(await onSite(ALL))) say(`${SECONDS / 1000} s after the last of them went into the trash, the Boutique does not show ${ALL} pieces again`)
      await row0.click(); took.push(`brought back ${await atOnce('restore', page.locator('.restore-documents__toggle'), [new RegExp(`${DRAFTS} Pieces`)])} ms`)
      await list(ours); const again = (await names()).length; if (again !== DRAFTS) say(`${again} of ${DRAFTS} pieces came back from the trash`)
      const on = await published(); if (on.length) say(`${on.length} pieces came back from the trash as published`)
    })
    free()
    note(`At ${width} px ${DRAFTS} pieces at once: ${took.join(', ')}.`)
    await context.close()
  }))
}
