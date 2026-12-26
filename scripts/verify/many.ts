import fs from 'node:fs'
import type { Browser, Page } from '@playwright/test'
import { check, openChromium, sleep, until } from './lib'
import { whole } from './pictures'
import { workbench } from './templates'

const pad = (n: number) => String(n).padStart(3, '0')
/** Names as people give them: a letter, a whole sentence, one word without an end, and some of them given twice. */
const nameOf = (n: number) => (n % 25 === 0 ? 'Solitaire ring' : n % 40 === 7 ? 'A' : n % 33 === 5 ? `A ring for the day the family comes together, with nine stones from three generations, number ${n}` : n === 100 ? 'Kadakkanaazhikkallumaalayodukoodiyamothiram' : `Ring ${n}`)
/** Some are sold, some follow the gold rate, some have a price of their own and some none. The first thirty stand in an order the house has given them, three with each number. */
const pieceOf = (n: number, photographs: number[]) => ({
  name: nameOf(n), slug: `many-${pad(n)}`, reference: `KM-${pad(n)}`, category: 'Ring', shortDescription: n % 4 ? `Piece ${n} of the verification run.` : undefined, images: [{ image: photographs[n % photographs.length], role: 'hero' }], metal: 'Gold', purity: '18kt',
  availability: n % 10 === 3 ? 'sold' : n % 10 === 6 ? 'made-to-order' : 'available', sellingMode: n % 24 === 21 ? 'enquire' : 'buy', sortOrder: n <= 30 ? Math.ceil(n / 3) : undefined, featured: n % 50 === 0,
  ...(n % 3 === 0 ? { goldWeight: 1 + n / 10, goldPurity: '18kt', diamondValue: n * 1000, labour: 5000 } : n % 3 === 1 ? { price: 10000 + n * 100 } : {}), _status: 'published',
})

export async function manyPieces(base: string, admin: { email: string; password: string }) {
  await check('many-pieces', 'Two hundred pieces: every page of the Boutique, the lists for search engines, the time each takes, the gold rate, and the admin', async ({ fail, note }) => {
    const screens = 'verify-report/screens', { auth, post, upload } = await workbench(base, admin), made: [string, number][] = []
    fs.mkdirSync(screens, { recursive: true })
    const begun = Date.now(), since = () => `${((Date.now() - begun) / 1000).toFixed(0)} s`
    const need = async (collection: string, data: unknown) => { const r = await post('/api/' + collection, data) as { doc?: { id: number; createdAt: string } }; if (!r.doc) throw new Error(`Could not create one of ${collection}: ${JSON.stringify(r).slice(0, 300)}`); made.push([collection, r.doc.id]); return r.doc }
    const several = async <T, R>(list: T[], fn: (one: T) => Promise<R>, beside = 4) => { const out: R[] = [], todo = list.map((one, i) => [one, i] as const); await Promise.all(Array.from({ length: beside }, async () => { for (let next = todo.shift(); next; next = todo.shift()) out[next[1]] = await fn(next[0]) })); return out }
    const time = async (path: string) => { const t = performance.now(), r = await fetch(base + path), body = await r.text(); return { ms: performance.now() - t, status: r.status, cache: r.headers.get('x-nextjs-cache'), kb: body.length / 1024, body } }
    const measure = async (paths: string[]) => { for (let round = 0; round < 3; round++) { await post('/api/globals/facts', {}); const said: string[] = []; for (const p of paths) { const r = await time(p); said.push(`${p} ${r.ms.toFixed(0)} ms ${r.status} ${r.cache} ${r.kb.toFixed(0)} KB`) } note(`made anew, round ${round + 1}: ${said.join('; ')}`); await sleep(5500) } }
    try {
      const photographs = await several([[200, 1200, 1500], [28, 1200, 1500], [60, 1500, 1200], [340, 1200, 1500], [120, 1000, 1500], [280, 1200, 1200]], async ([hue, w, h]) => { const id = await upload(`many-${hue}.jpg`, hue, { alt: 'A test picture' }, w, h); made.push(['media', id]); return id })
      const pieces: { id: number; createdAt: string }[] = await several(Array.from({ length: 9 }, (_, i) => i + 1), (n) => need('pieces', pieceOf(n, photographs)))
      const collection = await need('collections', { name: 'The collection of the many', slug: 'many-collection', pieces: pieces.slice(0, 5).map((p) => p.id), _status: 'published' })
      await need('pages', { title: 'The latest of many', slug: 'many-latest', layout: [{ blockType: 'pieceSelection', heading: 'The latest', mode: 'latest', limit: 6 }, { blockType: 'pieceSelection', heading: 'Featured', mode: 'featured', limit: 6 }], _status: 'published' })
      const page = await need('pages', { title: 'Chosen of many', slug: 'many-chosen', layout: [{ blockType: 'pieceSelection', heading: 'Chosen', mode: 'manual', pieces: [pieces[0].id] }], _status: 'published' })
      note(`nine pieces after ${since()}`)
      await sleep(5500)
      const paths = ['/shop', '/shop/many-009', '/shop/collections/many-collection', '/many-latest', '/sitemap.xml', '/site-index', '/llms.txt', '/']
      await measure(paths)
      const t = Date.now()
      pieces.push(...(await several(Array.from({ length: 191 }, (_, i) => i + 10), (n) => need('pieces', pieceOf(n, photographs)))))
      note(`191 more pieces in ${((Date.now() - t) / 1000).toFixed(1)} s`)
      const drafts = await several(Array.from({ length: 40 }, (_, i) => i + 1), (n) => need('pieces', { ...pieceOf(n, photographs), name: `Waiting ${pad(n)}`, slug: `waiting-${pad(n)}`, reference: `KW-${pad(n)}`, sortOrder: undefined, ...(n === 17 ? { shortDescription: 'A ring of [weight] g.' } : {}), _status: 'draft' }))
      note(`forty drafts after ${since()}`)
      const chosen = Array.from({ length: 120 }, (_, i) => pieces[(i * 7) % 200].id), patch = async (path: string, data: unknown) => { const t = Date.now(), r = await fetch(base + path, { method: 'PATCH', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) }), json = await r.json(); note(`PATCH ${path.slice(0, 80)}: ${r.status} in ${Date.now() - t} ms`); return json as { message?: string; errors?: { message: string }[]; docs?: unknown[] } }
      await patch(`/api/collections/${collection.id}`, { pieces: chosen, _status: 'published' })
      await sleep(5500)
      await measure([...paths, '/shop/page/2', '/shop/page/9', '/shop/page/10'])

      const same = new Map<string, number>()
      for (const p of pieces) same.set(p.createdAt, (same.get(p.createdAt) ?? 0) + 1)
      note(`of the 200 pieces ${[...same.values()].filter((n) => n > 1).reduce((a, b) => a + b, 0)} share their moment with another`)
      const shown: string[] = []
      for (let n = 1; n <= 9; n++) { const { body } = await time(n === 1 ? '/shop' : `/shop/page/${n}`), on = [...new Set([...body.matchAll(/href="\/shop\/(many-\d+)"/g)].map((m) => m[1]))]; shown.push(...on); note(`page ${n}: ${on.length} pieces, ${body.match(/Page \d+ of \d+/)?.[0]}, ${on.slice(0, 5).join(' ')} … ${on.at(-1)}`) }
      note(`in all ${shown.length}, ${new Set(shown).size} different`)

      const browser = await openChromium()
      for (const width of [390, 1440]) {
        const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1 }), page = await context.newPage()
        for (const [name, path] of [['first', '/shop'], ['last', '/shop/page/9'], ['after', '/shop/page/10'], ['latest', '/many-latest'], ['collection', '/shop/collections/many-collection']]) {
          await page.goto(base + path, { waitUntil: 'load' })
          await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)) } scrollTo({ top: 0, behavior: 'instant' }) })
          await sleep(400)
          fs.writeFileSync(`${screens}/many-${name}-${width}.png`, await whole(page))
        }
        await context.close()
      }
      note(`pages looked at after ${since()}`)
      await adminOfMany(browser, base, admin, { note, screens, pieces, drafts: drafts.map((d) => d.id), collection: collection.id, page: page.id })
      note(`the admin was looked at after ${since()}`)
    } catch (e) { fail(`It stopped: ${(e as Error).stack?.slice(0, 600)}`) } finally {
      const t = Date.now()
      for (const kind of ['pages', 'collections', 'pieces', 'media']) await several(made.filter(([c]) => c === kind), async ([c, id]) => { const r = await fetch(`${base}/api/${c}/${id}?trash=true`, { method: 'DELETE', headers: auth }); if (!r.ok) note(`${c} ${id} stays: ${r.status} ${(await r.text()).slice(0, 200)}`) })
      note(`taken away in ${((Date.now() - t) / 1000).toFixed(1)} s; ${since()} in all`)
      if (!(await until(async () => (await time('/shop')).body.includes('data-empty="boutique"'), 20000, 500))) fail('The Boutique is not empty again')
    }
  }, 14 * 60_000)
}

type Many = { note: (m: string) => void; screens: string; pieces: { id: number }[]; drafts: number[]; collection: number; page: number }
async function adminOfMany(browser: Browser, base: string, admin: { email: string; password: string }, { note, screens, pieces, collection, page: chosen }: Many) {
  await Promise.all([1280, 390].map(async (width) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 1, ...(width < 600 && { hasTouch: true, isMobile: true }) }), page = await context.newPage()
    await context.route((u) => /^https?:$/.test(u.protocol) && !['localhost', '127.0.0.1', new URL(base).hostname].includes(u.hostname), (r) => r.abort())
    let n = 0
    const shot = async (name: string) => { fs.writeFileSync(`${screens}/many-admin-${width}-${String(++n).padStart(2, '0')}-${name}.png`, await page.screenshot()) }
    const step = async (name: string, fn: () => Promise<unknown>) => { const t = Date.now(); try { await fn(); note(`${width} ${name}: ${Date.now() - t} ms`) } catch (e) { note(`${width} ${name} STOPPED after ${Date.now() - t} ms: ${(e as Error).message.split('\n').slice(0, 3).join(' ').slice(0, 300)}`) } await shot(name).catch(() => {}) }
    const rows = () => page.locator('.table tbody tr').count()
    const list = async (query = '') => { await page.goto(`${base}/admin/collections/pieces${query}`); await page.locator('.table tbody tr').first().waitFor(); await sleep(500) }
    const says = async (what: Page | null = page) => { const all = await what!.locator('.payload-toast-item').allInnerTexts(); note(`${width}   says: ${JSON.stringify(all)}`) }
    /** Pressed, asked, confirmed. While it works it is looked at five times a second. */
    const atOnce = async (name: string, press: () => Promise<unknown>) => {
      await press()
      await page.locator('#confirm-action').last().waitFor()
      await sleep(400)
      await shot(`${name}-asks`)
      const t = Date.now()
      await page.locator('#confirm-action').last().click()
      for (const at of [150, 600, 1500, 3000, 6000]) { await sleep(Math.max(0, at - (Date.now() - t))); if (await page.locator('.payload-toast-item').count()) break; await shot(`${name}-works-${at}`) }
      await page.locator('.payload-toast-item').first().waitFor({ timeout: 90000 })
      note(`${width}   ${name}: answered after ${Date.now() - t} ms`)
      await sleep(300); await says(); await shot(`${name}-answer`)
      await sleep(1500)
    }
    await step('sign-in', async () => { await page.goto(base + '/admin/login'); await page.locator('input[name="email"]').fill(admin.email); await page.locator('input[name="password"]').fill(admin.password); await page.locator('form button[type="submit"]').first().click(); await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 }); await page.locator('.kd').waitFor() })
    await step('list', () => list())
    note(`${width} rows on the first page: ${await rows()}`)
    await step('foot', async () => { await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await sleep(300) })
    await step('second-page', async () => { await page.locator('.paginator button', { hasText: /^2$/ }).first().click(); await page.waitForURL(/page=2/); await sleep(800) })
    await step('sorted', async () => { await list(); await page.locator('#heading-name .sort-column__desc').click(); await page.waitForURL(/sort=-name/); await sleep(800) })
    await step('search-name', async () => { await list(); await page.locator('#search-filter-input').fill('ring 187'); await page.waitForURL(/search=/); await sleep(1000); note(`${width} found by name: ${await rows()}`) })
    await step('search-reference', async () => { await page.locator('#search-filter-input').fill('KM-187'); await sleep(2500); note(`${width} found by reference: ${await rows()}`) })
    await step('filter', async () => { await list(); await page.locator('#toggle-list-filters').click(); await sleep(500); await page.locator('.where-builder__add-first-filter').click(); await sleep(500); await shot('filter-open'); await page.locator('.condition__field input').first().fill('Status'); await sleep(300); await shot('filter-field'); await page.locator('.rs__option').first().click(); await sleep(300); await page.locator('.condition__value .rs__control').first().click(); await sleep(300); await shot('filter-value'); await page.locator('.rs__option', { hasText: 'Draft' }).first().click(); await sleep(1500) })
    if (width > 600) {
      const waiting = '?limit=10&where[or][0][and][0][_status][equals]=draft'
      await step('choose-all', async () => { await list(waiting); await page.locator('#select-all').first().click(); await sleep(400); await shot('chosen-ten'); await page.locator('#select-all-across-pages').click(); await sleep(400) })
      await step('publish', () => atOnce('publish', () => page.locator('.list-selection button', { hasText: /^Publish$/ }).click()))
      await step('after-publish', async () => { await list(waiting); note(`still drafts: ${await rows()}`) })
      const ours = '?limit=100&search=waiting'
      await step('unpublish', async () => { await list(ours); await page.locator('#select-all').first().click(); await sleep(400); await atOnce('unpublish', () => page.locator('.list-selection button', { hasText: /^Unpublish$/ }).click()) })
      await step('trash', async () => { await list(ours); await page.locator('#select-all').first().click(); await sleep(400); await atOnce('trash', () => page.locator('.delete-documents__toggle').click()) })
      await step('trash-list', async () => { await page.goto(`${base}/admin/collections/pieces/trash?limit=100`); await page.locator('.table tbody tr').first().waitFor(); await sleep(500); note(`in the trash: ${await rows()}`) })
      await step('restore', async () => { await page.locator('#select-all').first().click(); await sleep(400); await atOnce('restore', () => page.locator('.restore-documents__toggle').click()) })
    } else await step('chosen', async () => { await list('?limit=50&search=waiting'); await page.locator('.table tbody tr input[type="checkbox"]').first().click(); await sleep(500) })
    await step('collection', async () => { await page.goto(`${base}/admin/collections/collections/${collection}`); await page.locator('#field-pieces').waitFor(); await sleep(1500); await page.locator('#field-pieces').scrollIntoViewIfNeeded(); note(`${width} chosen in the collection: ${await page.locator('#field-pieces .rs__multi-value').count()}`) })
    await step('collection-pick', async () => { const box = page.locator('#field-pieces input[role="combobox"], #field-pieces input').first(); await box.click(); await sleep(1500); await shot('collection-options'); await box.fill('ring 18'); await sleep(1500); note(`${width} offered: ${JSON.stringify((await page.locator('.rs__option').allInnerTexts()).slice(0, 12))}`); await shot('collection-typed'); await box.fill('solitaire'); await sleep(1500); note(`${width} offered: ${JSON.stringify((await page.locator('.rs__option').allInnerTexts()).slice(0, 12))}`) })
    await step('section-pick', async () => { await page.goto(`${base}/admin/collections/pages/${chosen}`); const box = page.locator('[id^="field-layout"][id$="pieces"] input').first(); await box.waitFor({ state: 'attached' }); await sleep(1500); await box.scrollIntoViewIfNeeded().catch(() => {}); await box.click(); await box.fill('ring 187'); await sleep(1500); await shot('section-typed'); await page.locator('.rs__option', { hasText: 'Ring 187' }).first().click(); await sleep(500) })
    note(`${width} piece 187 has the number ${pieces[186].id}`)
    await context.close()
  }))
}
