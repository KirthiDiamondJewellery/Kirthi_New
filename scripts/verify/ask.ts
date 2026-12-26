import AxeBuilder from '@axe-core/playwright'
import type { BrowserContextOptions, Page, Route } from '@playwright/test'
import { check, openChromium, sleep, until } from './lib'

/** A small phone: what is said has the least room there. */
const PHONE = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }
/** As a contacts app hands it over: with invisible marks around it and a dash of its own. */
const COPIED = '\u202D+91\u00A098470\u201355670\u202C'
/** From the button at the foot of the phone, or out of the menu where that one makes room for a button of the page itself. */
const openSheet = async (page: Page, by = '.dock .primary[data-open="enquire"]') => {
  if (!(await page.locator(by).isVisible())) { await page.locator('header [data-open="menu"]').click(); by = 'dialog.menu [data-open="enquire"]' }
  // Nobody has filled in a form after half a second. For as long the site takes a tap at the same place for the second of a hurried pair (Behaviours.tsx).
  await page.locator(by).click(); await page.waitForFunction(() => (document.getElementById('enquire') as HTMLDialogElement).open); await page.waitForTimeout(700)
}
const shut = async (page: Page) => { await page.keyboard.press('Escape'); await page.waitForTimeout(600) }
const visit = async (page: Page, url: string) => { await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(400) }
/** On to the first page by a link of the site, so that the scripts go on. */
const goHome = async (page: Page, base: string) => { await page.evaluate(() => (document.querySelector('.wordmark') as HTMLAnchorElement).click()); await page.waitForURL(base + '/') }
/** The form stands in two places. What is checked first holds for both. */
const FORMS = [
  { name: 'the sheet', box: '#enquire .ask', open: async (page: Page, base: string) => { await visit(page, base + '/'); await openSheet(page) } },
  // Scrolled so far that its first field lies beneath the bar at the top.
  { name: 'the contact page', box: '#enquire-form', open: async (page: Page, base: string) => { await visit(page, base + '/contact'); await page.evaluate(() => scrollTo(0, 230)) } },
]

/** What a visitor has before them: what they typed, what is marked and said, what the button says, and where the keyboard is. */
const seen = (page: Page, box: string) => page.evaluate((box) => {
  const ask = document.querySelector(box)!, button = ask.querySelector<HTMLButtonElement>('[type="submit"]')!, at = document.activeElement as HTMLInputElement, r = at.getBoundingClientRect()
  const fields = [...ask.querySelectorAll<HTMLInputElement>('label :is(input, select, textarea):not([name="website"])')]
  const lines = [...ask.querySelectorAll<HTMLElement>('[data-errors], .errors')].filter((e) => e.offsetParent && e.innerText.trim())
  return {
    typed: Object.fromEntries(fields.map((f) => [f.name, f.value])),
    wrong: Object.fromEntries(fields.filter((f) => f.getAttribute('aria-invalid') === 'true').map((f) => [f.name, f.closest('label')!.querySelector('.wrong')?.textContent ?? ''])),
    edges: Object.fromEntries(fields.map((f) => [f.name, getComputedStyle(f).borderTopWidth])),
    said: lines.map((e) => e.innerText.trim()).join(' '),
    saidCovered: lines.some((e) => { const s = e.getBoundingClientRect(); return [s.top + 4, s.bottom - 4].some((y) => !e.contains(document.elementFromPoint(s.x + 20, y))) }),
    button: button.offsetParent ? `${button.textContent}${button.disabled || button.getAttribute('aria-disabled') === 'true' ? ' (cannot be pressed)' : ''}` : 'none',
    at: at.name || at.className, atCovered: !at.contains(document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(r.height, 40) / 2)),
    thanked: [...ask.querySelectorAll<HTMLElement>('.sent')].some((e) => e.offsetParent && /request has reached us/.test(e.innerText)),
    address: location.pathname + location.search,
  }
}, box)

/**
 * The request form as a customer meets it on a phone: a slip in the number, a letter that is too long, a line that hangs,
 * a page that does not listen yet, no JavaScript at all. What was typed stays, and what to do next is said.
 */
export async function requestForm(base: string, admin: { email: string; password: string }) {
  await check('request-form', 'The request form: a slip is said at the field, a line that hangs is noticed, and nothing typed is lost', async ({ fail, note }) => {
    const login = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json()) as { token: string }
    const api = async (method: string, path: string, data?: unknown) => (await fetch(base + '/api' + path, { method, headers: { 'content-type': 'application/json', authorization: `JWT ${login.token}` }, body: data ? JSON.stringify(data) : undefined })).json()
    const made: string[] = []
    const make = async (path: string, data: object) => { const { doc } = await api('POST', path, { ...data, _status: 'published' }); if (!doc) throw new Error(`Nothing was made at ${path}`); made.push(`${path}/${doc.id}`); return doc.id as number }
    for (const [name, slug, locality, phone] of [['Form Kochi', 'form-kochi', 'Kochi', '+91 98470 00001'], ['Form Calicut', 'form-calicut', 'Calicut', '+91 98470 00002']]) await make('/boutiques', { name, slug, streetAddress: '1 Test Road', locality, phone, hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] })
    const piece = await make('/pieces', { name: 'Form ring', slug: 'form-ring' })
    if (!(await until(async () => (await (await fetch(base + '/')).text()).includes('Form Calicut') && (await fetch(base + '/shop/form-ring')).ok, 20_000, 500))) throw new Error('The entries made for this check do not appear')
    const stored = async (name: string) => (await api('GET', `/enquiries?limit=20&depth=0&where[name][equals]=${encodeURIComponent(name)}`)).docs as { id: number; phone: string; message?: string; doubt?: string; boutiqueChoice?: string }[]

    const browser = await openChromium()
    let line = 0
    // Every visitor has a line of their own, so that they are not counted together.
    const visitor = async (more: BrowserContextOptions = {}) => (await browser.newContext({ ...PHONE, extraHTTPHeaders: { 'x-real-ip': `10.77.0.${++line}` }, ...more })).newPage()
    try {
      await Promise.all(FORMS.map(async ({ name, box, open }) => {
        const page = await visitor(), at = (field: string) => `${box} [name="${field}"]`, send = `${box} [type="submit"]`, who = `Slip in ${name}`
        const answer = () => page.waitForResponse((r) => r.url().endsWith('/enquire') && r.request().method() === 'POST', { timeout: 10_000 }).then(() => page.waitForTimeout(500)).catch(() => fail(`${name}: the request was not sent`))
        await open(page, base)
        const { address } = await seen(page, box)

        // Two slips at once: each is said at its own field, the first gets the keyboard, and every word is still there.
        await page.fill(at('name'), '   '); await page.fill(at('phone'), '98470 86990 / 98470 86991'); await page.selectOption(at('boutique'), 'form-kochi'); await page.fill(at('message'), 'A ring for my sister.')
        await Promise.all([answer(), page.click(send)])
        let now = await seen(page, box)
        if (now.address !== address) fail(`${name}: after a slip the visitor is sent to ${now.address}`)
        if (JSON.stringify(now.typed) !== JSON.stringify({ name: '   ', phone: '98470 86990 / 98470 86991', boutique: 'form-kochi', message: 'A ring for my sister.' })) fail(`${name}: after a slip the form holds ${JSON.stringify(now.typed)}`)
        if (JSON.stringify(now.wrong) !== JSON.stringify({ name: 'Please give your name.', phone: 'Please give one phone number only, without an extension.' })) fail(`${name}: what is wrong is not said at the fields: ${JSON.stringify(now.wrong)}`)
        if (now.at !== 'name') fail(`${name}: the first field with an error does not get the keyboard, but “${now.at}”`)
        if (now.atCovered) fail(`${name}: the field with an error lies beneath the bar`)
        if (now.edges.name === now.edges.message) fail(`${name}: a field with an error is marked by its colour only`)
        const axe = await new AxeBuilder({ page }).include(box).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
        for (const v of axe.violations) fail(`${name}, with errors: ${v.id} (${v.impact}): ${v.help}. ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join('; ')}`)

        // Put right, the mark goes, and only that one.
        await page.locator(at('name')).pressSequentially(who); now = await seen(page, box)
        if (Object.keys(now.wrong).join() !== 'phone') fail(`${name}: after the name was put right these are marked: ${Object.keys(now.wrong).join(', ') || 'none'}`)

        // Nothing of a long letter is cut off without a word. The visitor hears that it is too long, and has it all.
        const letter = 'A letter about a ring. '.repeat(220).trim()
        await page.fill(at('name'), who); await page.fill(at('phone'), COPIED); await page.fill(at('message'), letter)
        await Promise.all([answer(), page.click(send)]); now = await seen(page, box)
        if (now.typed.message !== letter) fail(`${name}: of a letter of ${letter.length} signs ${now.typed.message.length} are left`)
        if (!/4,000.*5,059/.test(now.wrong.message ?? '')) fail(`${name}: nobody says that the letter is too long: ${JSON.stringify(now.wrong)} ${now.said}`)
        if (now.wrong.phone !== undefined) fail(`${name}: a number copied from a contacts app is refused: ${now.wrong.phone}`)

        // A line that hangs: the button says so and takes no second press, the fields take nothing that would not go with it, and after twenty seconds one can try again.
        await page.fill(at('message'), 'A ring for my sister.')
        const held: Route[] = []
        await page.route('**/enquire', (r) => { held.push(r) })
        await page.click(send); await page.waitForTimeout(300); now = await seen(page, box)
        if (now.button !== 'Sending (cannot be pressed)') fail(`${name}: while the request is on its way the button says “${now.button}”`)
        await page.locator(send).click({ force: true, timeout: 1000 }).catch(() => {}); await page.locator(at('phone')).press('Enter')
        await page.locator(at('message')).pressSequentially(' And a chain.')
        await page.waitForTimeout(300)
        if (held.length !== 1) fail(`${name}: pressed again while it waits, the request is sent ${held.length} times`)
        await sleep(21_000); now = await seen(page, box)
        if (!/could not be sent/.test(now.said) || now.button !== 'Send request') fail(`${name}: after twenty seconds without an answer it says “${now.said}”, and the button “${now.button}”`)
        if (now.saidCovered) fail(`${name}: what is said about a request that could not be sent lies beneath the bar, or outside the window`)
        if (now.typed.message !== 'A ring for my sister.') fail(`${name}: after a line that hung the letter reads “${now.typed.message}”`)
        await page.unrouteAll(); await Promise.all(held.map((r) => r.abort().catch(() => {})))

        // Then something can be added, it goes through, and the thanks take the place of the form.
        await page.fill(at('message'), 'A ring for my sister. And a chain.')
        await Promise.all([answer(), page.click(send)]); now = await seen(page, box)
        if (!now.thanked || now.button !== 'none') fail(`${name}: a good request is answered with ${JSON.stringify(now)}`)
        if (!/\bsent\b/.test(now.at) || now.atCovered) fail(`${name}: after sending, the keyboard is at “${now.at}”${now.atCovered ? ', beneath the bar' : ''}`)
        if (now.address !== address) fail(`${name}: after sending, the visitor is at ${now.address}`)
        const kept = await stored(who)
        if (kept.length !== 1 || kept[0].phone !== '+919847055670' || kept[0].boutiqueChoice !== 'form-kochi' || kept[0].message !== 'A ring for my sister. And a chain.') fail(`${name}: stored is ${JSON.stringify(kept)}`)
      }))

      // What was said has been read when the sheet closes. What was typed is still there.
      const page = await visitor(), sheet = FORMS[0].box
      await FORMS[0].open(page, base)
      await page.fill('#enquire [name="name"]', 'Second Look'); await page.fill('#enquire [name="phone"]', '12')
      await page.click('#enquire [type="submit"]'); await page.waitForTimeout(1200)
      if (!(await seen(page, sheet)).wrong.phone) fail('The sheet does not mark a number of two figures')
      await shut(page); await openSheet(page)
      const again = await seen(page, sheet)
      if (Object.keys(again.wrong).length || again.said) fail(`Opened again, the sheet still says ${JSON.stringify([again.wrong, again.said])}`)
      if (again.typed.name !== 'Second Look') fail('Closed and opened again, the sheet has lost what was typed')
      // An answer that comes while the sheet is closed waits for the visitor. Then the form is empty for the next request.
      await page.route('**/enquire', async (r) => { await sleep(2000); await r.continue() })
      await page.fill('#enquire [name="phone"]', '98470 55672'); await page.click('#enquire [type="submit"]'); await shut(page); await sleep(3000); await openSheet(page)
      if (!(await seen(page, sheet)).thanked) fail('Closed while the request was on its way, the sheet does not say afterwards that it arrived')
      await shut(page); await openSheet(page)
      const next = await seen(page, sheet)
      if (next.thanked || next.typed.name || next.button !== 'Send request') fail(`After the thanks the sheet does not open with an empty form: ${JSON.stringify(next)}`)

      // A weak line loses the time stamp, on a phone that is some years old. It is asked for again while the visitor writes, and not when they send.
      const weak = await visitor(), asked: number[] = []
      let come = false
      await weak.addInitScript(() => { delete (AbortSignal as { timeout?: unknown }).timeout })
      await weak.route('**/enquire/stamp', (r) => { asked.push(Date.now()); return come ? r.continue() : r.abort() })
      await FORMS[0].open(weak, base)
      await weak.fill('#enquire [name="name"]', 'Weak Line'); await weak.fill('#enquire [name="phone"]', '98470 55671')
      if (!(await until(async () => asked.length >= 2, 7000, 200))) fail('A time stamp that did not come is not asked for again while the sheet is open')
      come = true
      if (!(await until(async () => Boolean(await weak.locator('#enquire [name="t"]').inputValue()), 7000, 200))) fail('The time stamp does not come later either')
      await weak.waitForTimeout(2200)
      const before = asked.length
      await weak.click('#enquire [type="submit"]'); await weak.waitForTimeout(1500)
      if (asked.length !== before) fail('The time stamp is asked for in the moment of sending, and is then always fresh')
      const [slowly] = await stored('Weak Line')
      if (!slowly) fail('A request over a weak line was not stored'); else if (slowly.doubt) fail(`A visitor on a weak line is noted as “${slowly.doubt}”`)

      // On the page of a boutique the request is for it, from every button, until the visitor chooses for themselves.
      const local = await visitor(), shop = '#enquire [name="boutique"]', chosen = async (what: string, want: string) => { const is = await local.locator(shop).inputValue(); if (is !== want) fail(`${what}, the form is for “${is || 'Either'}”`) }
      await visit(local, base + '/form-kochi')
      await openSheet(local, 'main [data-open="enquire"]'); await chosen('Opened from the page of a boutique', 'form-kochi'); await shut(local)
      await openSheet(local); await chosen('Opened from the bar on the page of a boutique', 'form-kochi'); await shut(local)
      await goHome(local, base); await local.waitForTimeout(600)
      await openSheet(local); await chosen('Away from the page of the boutique', ''); await local.selectOption(shop, 'form-calicut'); await shut(local)
      await local.goBack(); await local.waitForURL('**/form-kochi'); await local.waitForTimeout(600)
      await openSheet(local); await chosen('After the visitor chose the other boutique', 'form-calicut')

      // The form on the contact page and the one in the sheet are one request, and the words stay when the visitor looks at another page. Once it is sent, both are empty.
      const twice = await visitor(), words = { name: 'Two Forms', phone: '98470 55673', boutique: 'form-calicut', message: 'A ring for my sister.' }
      const holds = async (what: string, box: string, want: object) => { const is = (await seen(twice, box)).typed; if (JSON.stringify(is) !== JSON.stringify(want)) fail(`${what} the form holds ${JSON.stringify(is)}`) }
      await visit(twice, base + '/contact')
      await twice.fill('#enquire-form [name="name"]', words.name); await twice.fill('#enquire-form [name="phone"]', words.phone); await twice.selectOption('#enquire-form [name="boutique"]', words.boutique)
      await goHome(twice, base); await twice.waitForTimeout(600)
      await openSheet(twice); await holds('Away from the contact page, on which a request was begun,', sheet, { ...words, message: '' }); await twice.fill('#enquire [name="message"]', words.message)
      // A browser extension that fills every field it finds has filled the one that people cannot see. That stays in this form.
      await twice.locator('#enquire [name="website"]').evaluate((f: HTMLInputElement) => { f.value = 'https://extension.test'; f.dispatchEvent(new Event('input', { bubbles: true })) }); await shut(twice)
      await twice.goBack(); await twice.waitForURL('**/contact'); await twice.waitForTimeout(800)
      await holds('Back on the contact page after the request was finished in the sheet,', '#enquire-form', words)
      const send = async () => { await twice.waitForTimeout(1500); await twice.click('#enquire-form [type="submit"]'); await twice.locator('#enquire-form .sent').waitFor({ timeout: 8000 }).catch(() => fail('The request from the contact page was not confirmed')) }
      await send()
      const [both] = await stored(words.name)
      if (both?.doubt) fail(`What an extension wrote into the form of the sheet is said of the request from the contact page: “${both.doubt}”`)
      // Somebody who has another request finds the way back to an empty form: by "Contact", and by the button in the menu.
      const anew = async (by: string, press: () => Promise<void>) => {
        await press()
        if (!(await until(async () => Boolean(await twice.locator('#enquire-form [name="t"]').inputValue()), 5000, 200)) || (await seen(twice, '#enquire-form')).button !== 'Send request') return fail(`After the thanks on the contact page, ${by} does not bring a new form`)
        if (!(await twice.evaluate(() => { const f = document.querySelector('#enquire-form [name="name"]')!, r = f.getBoundingClientRect(); return document.elementFromPoint(r.x + 20, r.y + 20) === f }))) fail(`After the thanks on the contact page, ${by} leaves the visitor away from the form`)
        await holds(`After the request was sent, ${by} leads back and`, '#enquire-form', { name: '', phone: '', boutique: '', message: '' })
      }
      await anew('“Contact”', () => twice.locator('footer a[href="/contact"]').click())
      await twice.fill('#enquire-form [name="name"]', 'Two Forms, once more'); await twice.fill('#enquire-form [name="phone"]', words.phone); await send()
      await anew('the button in the menu', async () => { await twice.locator('header [data-open="menu"]').click(); await twice.locator('dialog.menu [data-open="enquire"]').click(); await twice.waitForTimeout(400) })
      await goHome(twice, base); await twice.waitForTimeout(600)
      await openSheet(twice); await holds('After the request was sent,', sheet, { name: '', phone: '', boutique: '', message: '' })

      // Whoever leaves the contact page while the request is on its way hears in the sheet what became of it: that the line failed, and later that it has arrived.
      const gone = await visitor()
      await visit(gone, base + '/contact'); await gone.fill('#enquire-form [name="name"]', 'Gone On'); await gone.fill('#enquire-form [name="phone"]', '98470 55675')
      const leave = async (then: (r: Route) => Promise<void>) => {
        await gone.unrouteAll(); await gone.route('**/enquire', async (r) => { await sleep(1500); await then(r) })
        await gone.click('#enquire-form [type="submit"]'); await goHome(gone, base); await sleep(2500)
        await openSheet(gone); const is = await seen(gone, sheet); await shut(gone); return is
      }
      const lost = await leave((r) => r.abort())
      if (!/could not be sent/.test(lost.said) || lost.typed.name !== 'Gone On') fail(`After leaving the contact page with a request that could not be sent, the sheet says “${lost.said}” and holds ${JSON.stringify(lost.typed)}`)
      await gone.goBack(); await gone.waitForURL('**/contact'); await gone.waitForTimeout(800)
      if (!(await leave((r) => r.continue())).thanked) fail('After leaving the contact page while the request was on its way, nobody says that it arrived')

      // On a slow line the page is there long before it listens. The links know what was asked for, words typed by then stay, and the menu opens once it can.
      const slow = await visitor(), waiting: Route[] = [], hold = () => slow.route((u) => /\/_next\/static\/.*\.js/.test(u.pathname), (r) => { waiting.push(r) })
      const letGo = async () => { await slow.unrouteAll(); await Promise.all(waiting.splice(0).map((r) => r.continue().catch(() => {}))) }
      const early = async (path: string, by: string) => { await slow.goto(base + path, { waitUntil: 'commit' }); await slow.locator(by).click() }
      await hold()
      for (const by of ['main [data-open="enquire"]', '.dock [data-only="piece"]']) {
        await early('/shop/form-ring', by); await slow.waitForURL('**/contact**', { waitUntil: 'commit' })
        const [carried, named] = [await slow.locator('#enquire-form [name="piece"]').inputValue(), await slow.locator('#enquire-form').innerText()]
        if (carried !== String(piece) || !named.includes('Form ring')) fail(`Before the page listens, “${by}” on the page of a piece leads to a form that carries “${carried}”`)
      }
      await slow.fill('#enquire-form [name="name"]', 'Typed Early'); await letGo(); await slow.waitForTimeout(2500)
      await slow.fill('#enquire-form [name="phone"]', '12'); await slow.click('#enquire-form [type="submit"]'); await slow.waitForTimeout(1200)
      const typed = await seen(slow, '#enquire-form')
      if (typed.typed.name !== 'Typed Early' || !typed.wrong.phone || /error=/.test(typed.address)) fail(`What was typed before the page listened comes to this: ${JSON.stringify(typed)}`)
      // Sent before the page listened, the form comes back with its marks. Put right, nothing goes on saying that something is wrong. What stands in the way of the whole request does.
      await visit(slow, base + '/contact?error=name,phone')
      // Staff can put the form on the dark ground. All of it can be read there too.
      const dark = (on: boolean) => slow.evaluate((on) => { document.getElementById('enquire-form')!.parentElement!.classList.toggle('tone-deep', on) }, on)
      await dark(true)
      for (const v of (await new AxeBuilder({ page: slow }).include('#enquire-form').withRules(['color-contrast']).analyze()).violations) fail(`On the dark ground this cannot be read: ${v.nodes.map((x) => x.target.join(' ')).join('; ')}`)
      await dark(false)
      const says = async () => { const s = await seen(slow, '#enquire-form'); return [Object.keys(s.wrong).join(), s.said] }, one = await says()
      await slow.fill('#enquire-form [name="name"]', 'Typed Early'); const two = await says()
      await slow.fill('#enquire-form [name="phone"]', '98470 55674'); const three = await says()
      if (JSON.stringify([one, two, three]) !== JSON.stringify([['name,phone', 'Please check what is marked below.'], ['phone', 'Please check what is marked below.'], ['', '']])) fail(`While two marks are put right one after the other, the form says ${JSON.stringify([one, two, three])}`)
      await visit(slow, base + '/contact?error=down'); await slow.fill('#enquire-form [name="name"]', 'Typed Early')
      if (!/could not be stored just now\. Please call .*98470 00001/.test((await says())[1])) fail(`When a request could not be stored, the form says “${(await says())[1]}”`)
      // Anybody can write an address. A word that stands in it twice, or one that this page does not know, is no fault of the server and puts nothing odd on the page.
      for (const [query, want] of [['error=name&error=phone&sent=1&sent=2&piece=1&piece=2', ['name,phone', 'Please check what is marked below.']], ['error=constructor,other', ['', '']], [`sent=1.${'é'.repeat(32)}`, ['', '']]]) {
        const { status } = await fetch(`${base}/contact?${query}`)
        if (status !== 200) { fail(`/contact?${query} returned ${status}`); continue }
        await visit(slow, `${base}/contact?${query}`); const is = await says()
        if (JSON.stringify(is) !== JSON.stringify(want)) fail(`At /contact?${query} the form says ${JSON.stringify(is)}`)
      }
      await hold(); await early('/', 'header [data-open="menu"]'); await slow.waitForTimeout(300); await letGo()
      if (!(await until(async () => slow.evaluate(() => (document.getElementById('menu') as HTMLDialogElement).open), 8000, 200))) fail('A tap on Menu before the page listens is lost')
      if (/#/.test(slow.url())) fail(`The menu leaves ${slow.url()} in the address`)

      // Without JavaScript the same form says the same, one page further, and keeps the boutique the visitor came from.
      const plain = await visitor({ javaScriptEnabled: false }), field = (n: string) => plain.locator(`#enquire-form [name="${n}"]`)
      const covered = async (what: string, at: string) => { const [bar, first] = [await plain.locator('header.bar').boundingBox(), await plain.locator(at).first().boundingBox()]; if (!first || first.y < bar!.y + bar!.height) fail(`Without JavaScript ${what} beneath the bar at the top`) }
      await plain.goto(base + '/form-kochi'); await plain.locator('main a[data-open="enquire"]').click(); await plain.waitForURL('**/contact**')
      if ((await field('boutique').inputValue()) !== 'form-kochi') fail(`Without JavaScript the button of a boutique leads to a form for “${(await field('boutique').inputValue()) || 'Either'}”`)
      await field('name').fill('Without Scripts'); await field('phone').fill('12'); await field('message').fill('About a ring.')
      await plain.click('#enquire-form [type="submit"]'); await plain.waitForURL(/error=phone/)
      const said = await plain.locator('#enquire-form').innerText()
      if ((said.match(/Landlines in India start with 0/g) ?? []).length !== 1 || !/Please check what is marked below/.test(said)) fail(`Without JavaScript a wrong number is answered with “${said.slice(0, 200)}”`)
      if ((await field('boutique').inputValue()) !== 'form-kochi') fail('Without JavaScript the boutique is lost after a slip')
      await covered('the errors lie', '#enquire-form .errors')
      await plain.goBack()
      if ((await field('message').inputValue()) !== 'About a ring.') fail('Without JavaScript “Back” does not bring the words back')
      await field('phone').fill('0484 234 5678'); await plain.waitForTimeout(2200)
      await plain.click('#enquire-form [type="submit"]'); await plain.waitForURL(/[?&]sent=\d{13}\./)
      if (!/request has reached us/.test(await plain.locator('#enquire-form').innerText()) || (await field('name').isVisible())) fail('Without JavaScript the visitor is not thanked in place of the form')
      await covered('the thanks lie', '#enquire-form .sent')
      const [last] = await stored('Without Scripts')
      if (last?.phone !== '+914842345678' || last.boutiqueChoice !== 'form-kochi' || last.doubt) fail(`Without JavaScript this is stored: ${JSON.stringify(last)}`)
      note('In the sheet and on the contact page: two slips at once, a letter that is too long, a line that hangs for twenty seconds, then the thanks. Then an old error, an answer after closing or after leaving the page, a weak line, the page of a boutique, taps before the page listens, and the form without JavaScript.')
    } finally {
      await browser.close()
      for (const name of [...FORMS.map((f) => `Slip in ${f.name}`), 'Second Look', 'Weak Line', 'Two Forms', 'Gone On', 'Without Scripts']) for (const { id } of await stored(name)) made.push(`/enquiries/${id}`)
      for (const path of made) await api('DELETE', path).catch(() => {})
    }
  })
}
