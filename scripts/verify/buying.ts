import { gzipSync } from 'node:zlib'
import type { Page } from '@playwright/test'
import pg from 'pg'
import { opensAtOnce } from './ahead'
import { BUYING, measured } from './answers'
import { check, closeWithCheck, openChromium, runBeside, startServer, tail, until } from './lib'
import { barriers, keptTogether, onPaper, standsOut, staysPut, stopsInSight } from './look'
import { whole } from './pictures'
import { reading } from './reading'
import { templatesInWebKit, type ByTap } from './webkit'

type Say = (m: string) => void
type Env = Record<string, string>
type Rows = { pieces: Record<string, string>; orders: { name: string; path: string; says: string }[] }
/** What the checks of the templates lend: the look at one page, a page with every picture on it, and the comparison with a kept picture. */
type Lent = { shared: (page: Page, path: string, width: number, fail: Say) => Promise<void>; settle: (page: Page) => Promise<string[]>; compare: (name: string, shot: Buffer, fail: Say, note: Say) => void }

const JS_BUDGET = 170 * 1024, NOBODY = `/order/${'a'.repeat(40)}`
/** A form that comes back within three seconds was filled in by a machine, and is not taken. */
const A_PERSON = 3300
/** The keys of a trial, made up. With them the shop can open, and nothing can leave it: nobody answers at that address. */
const KEYS = { RAZORPAY_KEY_ID: 'rzp_test_made_up', RAZORPAY_KEY_SECRET: 'made-up-secret', RAZORPAY_WEBHOOK_SECRET: 'made-up-webhook', RAZORPAY_API: 'http://localhost:9' }

/** One save makes every page new. The build is shared with the site of the run, and so are the pages that lie in it. */
async function renew(site: string, admin: { email: string; password: string }) {
  const json = { 'content-type': 'application/json' }, { token } = (await (await fetch(site + '/api/users/login', { method: 'POST', headers: json, body: JSON.stringify(admin) })).json()) as { token?: string }
  const saved = await fetch(site + '/api/globals/facts', { method: 'POST', headers: { ...json, authorization: `JWT ${token}` }, body: '{}' })
  if (!saved.ok) throw new Error(`The pages of ${site} cannot be made new (${saved.status})`)
}

/** A house that sells online, on a database of its own beside the one of the run, with an order in every state. It is opened as often as somebody wants to look at it: without the keys of Razorpay, or with them. */
async function aShop(base: string, admin: { email: string; password: string }, env: Env) {
  const to = (name: string) => Object.assign(new URL(env.DATABASE_URL), { pathname: `/${name}` }).href, name = `${new URL(env.DATABASE_URL).pathname.slice(1)}_buying`
  const ask = async (statement: string) => { const c = new pg.Client({ connectionString: to('postgres') }); await c.connect(); try { await c.query(statement) } finally { await c.end() } }
  const gone = () => ask(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`), own = { ...env, DATABASE_URL: to(name) }
  await gone(); await ask(`CREATE DATABASE ${name}`)
  try {
    const tables = await runBeside('pnpm', ['payload', 'migrate'], own); if (!tables.ok) throw new Error(tail(tables.out, 12))
    const filled = await runBeside('pnpm', ['exec', 'tsx', 'scripts/verify/buyingRows.ts', admin.email, admin.password], { ...own, ...KEYS }), said = filled.out.match(/^ROWS (.+)$/m)?.[1]
    if (!said) throw new Error('The house that sells could not be made: ' + tail(filled.out, 12))
    let port = Number(new URL(base).port) + 1
    const open = async (keys: Partial<typeof KEYS>) => {
      const site = `http://localhost:${++port}`
      closeWithCheck({ close: (await startServer(port, { ...own, ...keys, INTERNAL_ORIGIN: site })).stop })
      await renew(site, admin)
      return site
    }
    return { rows: JSON.parse(said) as Rows, open, gone }
  } catch (e) { await gone(); throw e }
}

/** What a buyer has typed about himself. After the payment the address of the order may have been passed on, so none of it stands there in full. */
const PRIVATE = /12 Rose Street|7 Long Road|98000 0(?:0009|0010)|anitha@test\.invalid/
const plain = (html: string) => html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/ |\s+/g, ' ')

/**
 * The pages of a buyer in a real browser (27.3, 1, 4, 7 and 10): the piece, the form, an order in every state it can have,
 * complaints, and who sells. What happens between them, and at Razorpay, is looked at in shop.ts.
 */
export async function buyingPages(base: string, admin: { email: string; password: string }, env: Env | undefined, { shared, settle, compare }: Lent) {
  const kept: { shop?: ReturnType<typeof aShop> } = {}
  const NOT_YET = 'The run does not hand over yet which database it has, so no house that sells could be made beside it.'
  const shop = () => (kept.shop ??= aShop(base, admin, env!))

  await check('buying-closed', 'Buying without the keys of Razorpay: every page leads to the house, and none speaks of buying or paying', async ({ fail, note, wait }) => {
    if (!env) return wait(NOT_YET)
    const { rows, open } = await shop(), site = await open({}), ready = rows.pieces.ready
    const get = async (path: string) => { const r = await fetch(site + path, { redirect: 'manual' }); return { status: r.status, html: await r.text(), robots: r.headers.get('x-robots-tag') ?? '', cache: r.headers.get('cache-control') ?? '' } }
    const piece = await get(ready), form = await get(ready.replace('/shop/', '/buy/')), order = await get(NOBODY), list = await get('/shop')
    if (!plain(piece.html).includes('₹2,46,099')) fail(`${ready} does not show its price while the shop is closed`)
    if (!plain(piece.html).includes('Enquire about this piece')) fail(`${ready} does not lead to the house while the shop is closed`)
    if (form.status !== 200 || !/Online buying is closed/.test(plain(form.html)) || /<form|type="submit"/.test(form.html.slice(form.html.indexOf('<main'), form.html.indexOf('</main>')))) fail(`The form of a piece answers ${form.status} and does not say that the shop is closed, or can still be sent: ${plain(form.html).slice(0, 200)}`)
    if (!/noindex/.test(form.robots) || !/noindex/.test(order.robots)) fail('The form of a piece or the page of an order may be listed by search engines')
    if (order.status !== 404) fail(`An order that does not exist answers ${order.status}`)
    if (!/no-store/.test(order.cache) || !/no-store/.test(form.cache)) fail(`The page of an order or a form may be kept on the way: ${order.cache}; ${form.cache}`)
    if (/Buy this piece/.test(piece.html)) fail(`${ready} holds the words “Buy this piece” while nothing can be bought`)
    for (const [path, { html }] of [[ready, piece], ['/shop', list], ['/', await get('/')], ['/contact', await get('/contact')]] as const) {
      const word = plain(html).match(/\b(?:buy|buying|pay|paid|checkout|add to)\b.{0,30}/i)?.[0]
      if (word) fail(`${path} speaks of buying while nothing can be bought: “${word}”`)
      if (/href="\/buy\//.test(html)) fail(`${path} leads to a form that is closed`)
    }
    // Whoever has an order opens it, whether anybody else can buy or not.
    const paid = rows.orders.find((o) => o.name === 'paid')!
    if (!plain((await get(paid.path)).html).includes(paid.says)) fail('The page of an order that is paid does not open while the shop is closed')
    note('Looked at the piece, its form, an unknown order, The Boutique, the first page and the contact page of a house with everything but the keys.')
  })

  await check('buying-pages', 'Buying: the piece, the form, an order in every state, complaints and the seller, by finger, by keyboard, without script and in large letters', async ({ fail, note, wait, stopped }) => {
    if (!env) return wait(NOT_YET)
    const { rows, open } = await shop(), site = await open(KEYS), browser = await openChromium()
    const at = (name: string) => rows.orders.find((o) => o.name === name)!.path, form = rows.pieces.ready.replace('/shop/', '/buy/')
    const orders = new Map(rows.orders.map((o) => [o.path, o]))
    const others = [...Object.values(rows.pieces).filter((p) => /ready|to-order|dear|enquiry|bare|long-name|buying-(?:waiting|held|sold|paid)$/.test(p)), ...['ready', 'to-order', 'dear', 'enquiry', 'long-name', 'held', 'sold', 'waiting'].map((n) => rows.pieces[n].replace('/shop/', '/buy/')), `${form}?from=${at('waiting').slice(7)}`, '/shop', '/contact', '/complaints', '/who-you-buy-from', NOBODY]

    /** What must hold on every one of these pages, whatever it says. */
    async function holds(page: Page, path: string, width: number, say: Say) {
      const order = orders.get(path), asked: string[] = [], errors: string[] = []
      const ask = (r: { url: () => string }) => { if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== site) asked.push(new URL(r.url()).host) }
      const hear = (m: { type: () => string; text: () => string }) => { if ((m.type() === 'error' && path !== NOBODY) || /hydrat/i.test(m.text())) errors.push(m.text()) }, crash = (e: Error) => errors.push(String(e))
      page.on('request', ask); page.on('console', hear); page.on('pageerror', crash)
      const r = await page.goto(site + path, { waitUntil: 'load' })
      await page.waitForTimeout(250)
      if (r?.status() !== (path === NOBODY ? 404 : 200)) say(`${path} answers ${r?.status()}`)
      await shared(page, path, width, say)
      const is = await page.evaluate(() => {
        const main = document.querySelector('main') as HTMLElement
        return {
          says: document.querySelector('h1')?.textContent ?? '', text: main.innerText, main: [...main.querySelectorAll('.btn.primary')].filter((e) => e.getClientRects().length).map((e) => (e.textContent ?? '').trim()),
          pays: [...main.querySelectorAll('a')].filter((a) => a.host !== location.host && /^https?:$/.test(a.protocol) && /^Pay /.test(a.textContent ?? '')).length,
          tiny: [...document.querySelectorAll('.buying :not(.hp *)')].filter((e) => e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 16 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((e) => (e.textContent ?? '').trim().slice(0, 30)),
          foreign: [...document.querySelectorAll('[src], [srcset], link[href]:not([rel="canonical"], [rel="alternate"])')].flatMap((e) => [e.getAttribute('src'), e.getAttribute('srcset'), e.matches('link') ? e.getAttribute('href') : null]).filter((u) => u && /^(https?:)?\/\//.test(u) && !u.startsWith(location.origin)),
        }
      })
      if (order && is.says.replace(/ /g, ' ') !== order.says) say(`The order “${order.name}” says “${is.says}” and not “${order.says}”`)
      if (order && Boolean(is.pays) !== ['waiting', 'waiting-made', 'waiting-collect', 'waiting-other', 'failed', 'held-by-another', 'ordered'].includes(order.name)) say(`The order “${order.name}” ${is.pays ? 'offers to pay' : 'cannot be paid'}`)
      if (order && !/^(?:Check and pay|Pay by bank transfer)$/.test(order.says) && PRIVATE.test(is.text)) say(`The order “${order.name}” shows what only its buyer should read: ${is.text.match(PRIVATE)?.[0].slice(0, 6)}…`)
      if (is.tiny.length) say(`${path} @${width}: text smaller than 16 px: ${is.tiny.slice(0, 3).join(', ')}`)
      // “Pay” stands on the page twice, above and at its end.
      if (new Set(is.main).size > 1) say(`${path} @${width} has more than one main button: ${is.main.join(', ')}`)
      for (const host of new Set([...asked, ...is.foreign.map((u) => new URL(u!, site).host)])) say(`${path} asks ${host} for something`)
      if (errors.length) say(`${path} @${width}: ${errors.slice(0, 2).join(' | ')}`)
      page.off('request', ask); page.off('console', hear); page.off('pageerror', crash)
    }
    // The page of an order asks every six seconds whether something has changed. Here nothing does, unless a check says so.
    let answer: object = {}
    const aPage = async (width: number, more: object = {}) => {
      const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1024, isMobile: width < 768, ...more })
      await context.route('**/order/*/step', (r) => (r.request().headers().accept?.includes('json') ? r.fulfill({ json: answer }) : r.continue()))
      return context.newPage()
    }

    // ---- Every page and every state, at three widths ----
    const paths = [...others, ...orders.keys()]
    let weighed = 0
    await Promise.all([320, 390, 1440].map(async (width) => {
      const page = await aPage(width), weights = new Map<string, number>()
      if (width === 390) page.on('response', async (r) => { if (r.request().resourceType() === 'script' && !weights.has(r.url())) { weights.set(r.url(), 0); weights.set(r.url(), gzipSync(await r.body().catch(() => Buffer.alloc(0))).length) } })
      for (const path of paths) {
        if (stopped()) return
        // Two columns of pieces on so narrow a phone are as narrow as they look.
        if (path === '/shop' && width === 320) continue
        await holds(page, path, width, fail)
        if (width !== 320) for (const m of await barriers(page)) fail(`${path} @${width}: ${m}`)
      }
      if ((await page.context().cookies()).length) fail(`These pages leave a cookie: ${(await page.context().cookies()).map((c) => c.name).join(', ')}`)
      if (width === 390) weighed = [...weights.values()].reduce((n, w) => n + w, 0)
      await page.context().close()
    }))
    // Everything that any of them loads, together: no single one of them can weigh more.
    note(`${paths.length} pages at 320, 390 and 1440 px, ${rows.orders.length} of them orders; the accessibility engine at 390 and 1440. All their script together: ${(weighed / 1024).toFixed(1)} KB.`)
    if (weighed > JS_BUDGET) fail(`The pages of a buyer load ${(weighed / 1024).toFixed(1)} KB of script`)

    // ---- One main button at a time, at the foot of a phone as well ----
    const thumb = await aPage(390), foot = async () => ((await thumb.locator('.dock').isVisible()) ? (await thumb.locator('.dock a:visible').allInnerTexts()).join(', ') : 'nothing')
    for (const [name, top, by] of [['ready', 'Enquire, Buy this piece', '#buy .btn.primary'], ['held', 'Enquire, Consultation', '.btn.primary[data-open="enquire"]']]) {
      await thumb.goto(site + rows.pieces[name], { waitUntil: 'load' })
      if (!(await until(async () => (await foot()) === top, 4000, 100))) fail(`${rows.pieces[name]}: at the foot of a phone stands “${await foot()}” and not “${top}”`)
      await thumb.locator(`main ${by}`).first().evaluate((b) => b.scrollIntoView({ block: 'center', behavior: 'instant' }))
      if (!(await until(async () => (await foot()) === 'nothing', 4000, 100))) fail(`${rows.pieces[name]}: while the main button of the page is in sight, “${await foot()}” stands at the foot as well`)
    }
    await thumb.context().close()

    // ---- Letters twice as large, the ring of the keyboard, the mouse, paper ----
    const eye = await aPage(1280, { isMobile: false, hasTouch: false }), some = [form, at('waiting'), at('paid'), at('on-its-way-other'), '/complaints', '/who-you-buy-from']
    for (const path of some) {
      // Between two whole dates a line may end.
      for (const look of [keptTogether, onPaper, standsOut, staysPut, stopsInSight]) await look(eye, site + path, (m) => { if (!/: “[^”]*20\d\d to \d[^”]*”$/.test(m)) fail(`${path}: ${m}`) })
      for (const width of [390, 1280]) {
        await eye.setViewportSize({ width, height: 844 }); await eye.goto(site + path, { waitUntil: 'load' })
        await eye.evaluate(() => { const all = [...document.querySelectorAll<HTMLElement>('body *')], sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize)); all.forEach((e, i) => { e.style.fontSize = `${sizes[i] * 2}px` }) })
        const { cut } = await reading(eye); if (cut.length) fail(`${path} @${width} with letters twice as large: ${cut.slice(0, 3).join('; ')}`)
      }
    }
    await eye.context().close()

    // ---- The form with the keyboard alone ----
    const focus = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLInputElement; return { id: e.id, name: e.name ?? '', value: e.value ?? '', text: (e.textContent ?? '').trim() } })
    /** Goes on with the Tab key until it stands on this field or this button. */
    const goTo = async (page: Page, what: string) => { for (let n = 0; n < 120; n++) { await page.keyboard.press('Tab'); const f = await focus(page); if (f.name === what || f.text === what || f.value === what) return true } fail(`The Tab key never reaches “${what}”`); return false }
    const answered = (page: Page) => page.waitForFunction(() => document.activeElement?.id === 'now' || location.pathname.startsWith('/order/'), undefined, { timeout: 30_000 }).then(() => true, () => false)
    /** The sentences of the box that lead to a field nobody can see. */
    const lost = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLAnchorElement>('#now li a')].flatMap((a) => (document.querySelector(a.hash)?.getClientRects().length ? [] : [a.textContent])))
    const keys = await aPage(1280, { isMobile: false, hasTouch: false })
    // Its order keeps the piece from everybody else, so it is another one than below.
    await keys.goto(site + rows.pieces['long-name'].replace('/shop/', '/buy/'), { waitUntil: 'load' })
    await keys.waitForTimeout(A_PERSON)
    await goTo(keys, 'courier'); await keys.keyboard.press('Space')
    await goTo(keys, 'state'); await keys.keyboard.type('Tamil')
    await goTo(keys, 'Continue'); await keys.keyboard.press('Enter')
    if (!(await answered(keys))) fail('After a form that is not complete the box with the errors does not get the focus')
    else if (await keys.evaluate(() => document.getElementById('now')!.getBoundingClientRect().top < document.querySelector('header')!.getBoundingClientRect().bottom)) fail('After a form that is not complete the bar lies over the list of what is wrong')
    const [title, box, state, courier] = [await keys.title(), await keys.locator('#now').innerText().catch(() => ''), await keys.inputValue('[name=state]'), await keys.locator('[name=delivery][value=courier]').isChecked()]
    if (!/^Error: /.test(title)) fail(`After a form that is not complete the title is “${title}”`)
    if (!/Please look at these \d+ fields again/.test(box)) fail(`After a form that is not complete the box says “${box.slice(0, 200)}”`)
    if (state !== '33' || !courier) fail(`After an error the State is “${state}” and the courier is ${courier ? '' : 'no longer '}chosen`)
    // A sentence of the box leads to its field.
    for (const says of await lost(keys)) fail(`A courier is chosen, and this sentence of the box leads to no field that can be seen: ${says}`)
    await keys.keyboard.press('Tab'); await keys.keyboard.press('Enter'); await keys.waitForTimeout(200)
    if ((await focus(keys)).name !== 'name') fail(`The first sentence of the box leads to “${(await focus(keys)).name}” and not to the name`)
    for (const m of await barriers(keys)) fail(`The form with its errors: ${m}`)
    // Filled in, it leads to the order. The address is on the way: nobody has to press anything twice.
    for (const [field, value] of [['name', 'Test Buyer'], ['email', 'buyer@test.invalid'], ['phone', '98000 00020'], ['addressLine', '1 Test Road'], ['locality', 'Test Side'], ['pin', '600001'], ['town', 'Chennai'], ['pan', 'ABCPE1234F'], ['bornDay', '1'], ['bornMonth', '2'], ['bornYear', '1980']]) {
      if (field !== 'name' && !(await goTo(keys, field))) break
      await keys.keyboard.press('ControlOrMeta+a'); await keys.keyboard.type(value)
    }
    await goTo(keys, 'agree'); await keys.keyboard.press('Space')
    await goTo(keys, 'Continue'); await keys.keyboard.press('Enter')
    await keys.waitForURL(/\/order\/[0-9a-f]{40}/, { timeout: 30_000 }).catch(async () => fail(`A form that is complete does not lead to its order: ${(await keys.locator('#now').innerText().catch(() => '')).slice(0, 300)}`))
    await keys.context().close()

    // ---- A line that breaks, and one that is slow ----
    const far = await aPage(390), press = () => far.getByRole('button', { name: 'Continue' }).click(), tells = () => far.locator('#now').innerText()
    const has = () => far.evaluate(() => ['name', 'landmark', 'state'].map((n) => document.querySelector<HTMLInputElement>(`main [name=${n}]`)!.value).join(', '))
    let arrives: Promise<void> | null = null, go = () => {}
    await far.route('**/buy/**', async (r) => { if (r.request().method() !== 'POST') return r.fallback(); if (!arrives) return r.abort(); await arrives; await r.fallback() })
    await far.goto(site + form, { waitUntil: 'load' }); await far.waitForTimeout(A_PERSON)
    // What a screen reader hears at the State. Where the buyer himself lives counts only when he collects the piece.
    const cdp = await far.context().newCDPSession(far), heard = async () => { const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector('main [name=state]')` }), { nodes } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false }); return `${nodes[0].name?.value}: ${nodes[0].description?.value ?? ''}` }
    await far.locator('[name=delivery][value=collect]').check()
    if (!/^State or union territory: The State where you live\./.test(await heard())) fail(`At the State a screen reader hears “${await heard()}” when the piece is collected`)
    await far.locator('[name=delivery][value=courier]').check(); await far.fill('[name=name]', 'Test Buyer')
    if ((await heard()) !== 'State or union territory: ') fail(`At the State a screen reader hears “${await heard()}” when a courier brings the piece`)
    await press(); await answered(far)
    if (!/We could not accept the form\. Please try once more, or call us\./.test(await tells()) || (await has()) !== 'Test Buyer, , ') fail(`When the network fails the form says “${await tells()}” and has kept “${await has()}”`)
    arrives = new Promise((done) => { go = done })
    await press(); await far.fill('[name=landmark]', 'By the river'); await far.selectOption('[name=state]', '33'); go(); await answered(far)
    if (!/Please look at these \d+ fields again/.test(await tells()) || (await has()) !== 'Test Buyer, By the river, 33') fail(`What somebody types while the answer is on its way does not stay: the form has “${await has()}” and says “${(await tells()).slice(0, 80)}”`)
    // A browser that translates the page puts every text into elements of its own. What an answer changes has to change all the same.
    await far.evaluate(() => {
      const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), texts: Text[] = []
      while (all.nextNode()) texts.push(all.currentNode as Text)
      for (const t of texts) if (t.textContent!.trim() && !t.parentElement!.closest('script, style, option, textarea')) { const own = document.createElement('font'); own.textContent = t.textContent; t.replaceWith(own) }
    })
    await far.fill('[name=addressLine]', '1 Test Road'); await press(); await answered(far)
    const named = Number((await tells()).match(/these (\d+) fields/)?.[1]), listed = await far.locator('#now li').count()
    if (!listed || named !== listed) fail(`On a translated page the form speaks of ${named} fields and lists ${listed}`)
    // Put in on purpose: nothing is chosen any more, so the address is gone, and what is wrong with it leads nowhere.
    if ((await lost(far)).length) fail(`These sentences of the box lead to no field that can be seen: ${(await lost(far)).join(' ')}`)
    await far.evaluate(() => { for (const way of document.querySelectorAll<HTMLInputElement>('[name=delivery]')) way.checked = false })
    if (!(await lost(far)).length) fail('A sentence that leads to a field nobody can see is not noticed')
    await far.context().close()

    // ---- The page of an order while it waits ----
    const waiting = await aPage(390), html = await (await fetch(site + at('waiting'))).text(), until5 = Date.parse(html.match(/<time dateTime="([^"]+)"/i)?.[1] ?? '') - 5 * 60_000
    await waiting.clock.install({ time: until5 - 3000 })
    await waiting.goto(site + at('waiting'), { waitUntil: 'load' })
    if (/Five minutes are left/.test(await waiting.locator('#now').innerText())) fail('The page of an order says too early that five minutes are left')
    await waiting.clock.runFor(5000)
    if (!/Five minutes are left\. Press “I need more time” if you need it\./.test(await waiting.locator('#now').innerText())) fail(`Five minutes before the time ends the page of an order says “${await waiting.locator('#now').innerText()}”`)
    await waiting.context().close()
    // Whoever has perhaps paid already, or cannot pay, is not asked to. So he is not told either how much time he has for it.
    for (const name of ['unknown', 'no-link']) {
      const unsure = await aPage(390)
      await unsure.clock.install({ time: until5 - 60_000 })
      await unsure.goto(site + at(name), { waitUntil: 'load' }); await unsure.clock.runFor(120_000)
      if (/minutes are left/.test(await unsure.locator('#now').innerText())) fail(`${name}: an order that nobody is asked to pay says how many minutes are left to pay it`)
      await unsure.context().close()
    }
    const busy = await aPage(390), left = () => busy.evaluate(() => !(window as { same?: true }).same).catch(() => true)
    await busy.goto(site + at('waiting'), { waitUntil: 'load' }); await busy.evaluate(() => { (window as { same?: true }).same = true })
    await busy.getByRole('button', { name: 'I need more time' }).focus()
    // The site answers with its own words. What the clock shows where the reader is has been added here.
    const stands = await busy.locator('#now').innerText(), first = await busy.locator('#now p').first().innerText()
    answer = { mark: 'another', says: first.replace(/\s/g, ' ').replace(/ \([\d:]+ where you are\)/, '') }
    await busy.waitForResponse((r) => r.url().endsWith('/step'), { timeout: 12_000 }); await busy.waitForTimeout(300)
    if ((await busy.locator('#now').innerText()) !== stands || (await left())) fail('The page of an order says twice what stands there already')
    answer = { mark: 'another', says: 'Your payment has arrived.' }
    const told = busy.locator('#now', { hasText: 'Your payment has arrived. Show the order' })
    if (!(await told.waitFor({ timeout: 12_000 }).then(() => true, () => false)) || (await left())) fail('Whoever stands on a button of an order is taken away from it when something has changed, or is not told')
    answer = {}
    await busy.goto(site + at('waiting'), { waitUntil: 'load' }); await busy.evaluate(() => { (window as { same?: true }).same = true })
    answer = { mark: 'another', says: 'Your payment has arrived.' }
    if (!(await until(left, 12_000, 300))) fail('The page of an order does not show by itself that something has changed')
    answer = {}
    await busy.context().close()

    // ---- Without script ----
    const bare = await aPage(390, { javaScriptEnabled: false })
    await bare.goto(site + form); await bare.waitForTimeout(A_PERSON)
    await bare.locator('[name=delivery][value=courier]').check(); await bare.selectOption('[name=state]', '33')
    await Promise.all([bare.waitForNavigation(), bare.getByRole('button', { name: 'Continue' }).click()])
    if (!/Please look at these \d+ fields again/.test(await bare.locator('#now').innerText()) || (await bare.inputValue('[name=state]')) !== '33') fail('Without script the form does not say what is missing, or forgets the State')
    await bare.goto(site + at('no-link')); await Promise.all([bare.waitForNavigation(), bare.getByRole('button', { name: 'Try again' }).click()])
    if (!new URL(bare.url()).pathname.endsWith(at('no-link')) || !/[?&]said=/.test(bare.url())) fail(`Without script “Try again” leads to ${bare.url()}`)
    await bare.goto(site + '/complaints')
    for (const [field, value] of [['name', 'Test Buyer'], ['email', 'buyer@test.invalid'], ['text', 'The clasp of the ring opens by itself.']]) await bare.fill(`main [name=${field}]`, value)
    await Promise.all([bare.waitForNavigation(), bare.locator('main form button').click()])
    const number = (await bare.locator('#now').innerText()).match(/number ([A-Z0-9]{10})\b/)?.[1]
    if (!number) fail(`Without script a complaint gets no number: ${(await bare.locator('main').innerText()).slice(0, 200)}`)
    else { await bare.goto(`${site}/complaints/${number}`); if (/Test Buyer|clasp|buyer@/.test(await bare.locator('main').innerText())) fail('The page of a complaint says who complained, or of what') }
    await bare.context().close()

    // ---- Pictures for comparison. What changes from day to day is written the same in all of them. ----
    for (const width of [390, 1440]) {
      const page = await aPage(width)
      const picture = async (name: string) => {
        // The logo in the foot of a long page is asked for only when somebody comes near it.
        const gone = await settle(page)
        if (gone.length) fail(`${name} at ${width} px: these pictures never came: ${gone.join(', ')}`)
        await page.evaluate(() => {
          const texts = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
          while (texts.nextNode()) texts.currentNode.textContent = texts.currentNode.textContent!.replace(/\b\d\d:\d\d\b/g, '12:00').replace(/\b\d{1,2}([\s ])(January|February|March|April|May|June|July|August|September|October|November|December)(?:([\s ])\d{4})?/g, (_, a, _m, b) => `15${a}October${b ? `${b}2026` : ''}`).replace(/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/g, 'Thursday').replace(/\b\d+([\s ])minutes?\b/g, '27$1minutes')
            // Late in the evening a time to pay lies on the next day, and the boutiques are closed.
            .replace(/12:00(?:\stoday|\son\s15\sOctober(?!\s2026))/g, '12:00').replace(/ We answer again .*$/, '').replace(/(until you paid:)\s[A-Z0-9]{10}/, '$1 ABCDEFGHJK')
          ;(document.activeElement as HTMLElement).blur(); scrollTo(0, 0)
        })
        compare(`buying-${name}-${width}`, await whole(page), fail, note)
      }
      for (const [name, path] of [['piece', rows.pieces.ready], ['held', rows.pieces.held], ['form', form], ['waiting', at('waiting')], ['paid', at('paid')], ['complaints', '/complaints']]) { await page.goto(site + path, { waitUntil: 'networkidle' }); await picture(name) }
      await page.goto(site + form, { waitUntil: 'load' }); await page.waitForTimeout(A_PERSON); await page.getByRole('button', { name: 'Continue' }).click()
      if (await answered(page)) {
        for (const says of await lost(page)) fail(`Nothing is filled in, and this sentence of the box leads to no field that can be seen: ${says}`)
        await picture('errors')
      }
      await page.context().close()
    }

    // ---- The check is checked: each of these faults has to be noticed ----
    // What stands in the HTML of a page alone React takes out again as soon as it wakes the page. So these come without their scripts.
    const wrong = await aPage(390), still = (h: string) => h.replace(/<script\b[\s\S]*?<\/script>/g, '')
    let noticed = 0
    const faults: [what: string, path: string, says: RegExp, change: (html: string) => string][] = [
      ['a picture from another host on the form', form, /asks example\.com for something/, (h) => h.replace('</body>', '<img alt="" src="https://example.com/pixel.gif"></body>')],
      ['a button without room for a finger', at('waiting'), /touch targets under 44px/, (h) => h.replace('</head>', '<style>main .btn { min-height: 0 !important; height: 30px !important; padding: 0 !important }</style></head>')],
      ['a line too small to read', at('paid'), /text smaller than 16 px: including GST/, (h) => h.replace('</head>', '<style>.buying .note { font-size: 14px !important }</style></head>')],
      ['a page that says something else than its order', at('pending'), /The order “pending” says “Paid\.” and not “Check and pay”/, (h) => h.replace(/(<h1[^>]*>)[^<]*/, '$1Paid.')],
      ['a second way to pay while the bank has not answered', at('pending'), /The order “pending” offers to pay/, (h) => h.replace('</main>', '<a href="https://payment.test/again">Pay again</a></main>')],
      ['a street on the page of a paid order', at('paid'), /The order “paid” shows what only its buyer should read/, (h) => h.replace('</main>', '<p>12 Rose Street</p></main>')],
      ['two main buttons', at('waiting'), /has more than one main button: Pay/, (h) => h.replace('</main>', '<a class="btn primary" href="/shop">The Boutique</a></main>')],
      ['a field without a name', '/complaints', /label/, (h) => h.replace('</main>', '<input name="unnamed" style="height: 50px"></main>')],
    ]
    for (const [what, path, says, change] of faults) {
      await wrong.route(site + path, async (r) => { const a = await r.fetch(), before = await a.text(), after = change(before); if (after === before) fail(`The fault “${what}” finds nothing to change any more`); await r.fulfill({ response: a, body: still(after) }) })
      const said: string[] = []
      await holds(wrong, path, 390, (m) => said.push(m)); said.push(...(await barriers(wrong)))
      if (said.some((m) => says.test(m))) noticed++
      else fail(`This check does not notice ${what}. It says: ${said.slice(0, 2).join('; ') || 'nothing'}`)
      await wrong.unroute(site + path)
    }
    const byTap: ByTap = (browser, fail, note) => opensAtOnce(browser, site, [[rows.pieces.ready, '/who-you-buy-from']], fail, note)
    await byTap(browser, fail, note)
    await browser.close()
    note(`By keyboard: the form with errors and complete. Without script: the form, a button of an order, a complaint. ${noticed} of ${faults.length} faults put in on purpose were noticed.`)
    await templatesInWebKit(site, [rows.pieces.ready, form, at('waiting'), at('paid'), '/complaints', '/who-you-buy-from'], null, shared, fail, note, byTap)
  })

  await check('buying-answers', 'A finger that buys is answered within 200 ms on a slow phone: the button at the foot, the form, courier or boutique', async ({ fail, note, wait }) => {
    if (!env) return wait(NOT_YET)
    const { rows, open } = await shop(), site = await open(KEYS), browser = await openChromium()
    try {
      const { tried } = await measured(browser, site, [rows.pieces.ready], BUYING, fail, note)
      for (const { what } of BUYING) if (!tried.has(what)) fail(`Not tried, because the page does not have it: ${what}.`)
    } finally { await browser.close() }
  })

  if (!kept.shop) return
  await kept.shop.then((s) => s.gone(), () => {})
  // What these pages left in the build is gone with one save.
  await renew(base, admin)
}
