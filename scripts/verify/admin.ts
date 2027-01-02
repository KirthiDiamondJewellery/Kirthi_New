import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import sharp from 'sharp'
import { LIMITS, MB } from '../../src/lib/fileKinds'
import { lookInto } from '../../src/lib/filmPlace'
import { paper as pdf } from '../../tests/paper'
import { indiaDate } from '../../src/lib/india'
import { check, isBreak, openChromium, until } from './lib'
import { headOfScreen } from './screens'
import type { Stores } from './papers'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

type Who = { email: string; password: string }
/** Signs somebody in through the real screen. */
export async function signIn(page: Page, base: string, { email, password }: Who) {
  await page.goto(base + '/admin/login')
  await page.fill('input[name="email"]', email)
  await page.fill('input[name="password"]', password)
  await page.locator('form button[type="submit"]').click()
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 })
  // The first screen is still on its way, and would break off whatever is opened next.
  await page.locator('.kd').waitFor({ timeout: 20000 })
}
type Res = { ok: boolean; status: number; body: Record<string, any> } // eslint-disable-line @typescript-eslint/no-explicit-any
/** The same signed-in browser session the admin screens use: requests are made from inside the page. */
const callFrom = (page: Page) => (method: string, path: string, data?: unknown): Promise<Res> =>
  page.evaluate(async ([m, p, d]) => {
    const r = await fetch(p as string, { method: m as string, headers: d ? { 'content-type': 'application/json' } : {}, body: d ? JSON.stringify(d) : undefined })
    const text = await r.text()
    let body: unknown = {}
    try { body = JSON.parse(text) } catch { body = { text: text.slice(0, 300) } }
    return { ok: r.ok, status: r.status, body } as never
  }, [method, path, data] as const)
const uploadFrom = (page: Page) => (name: string, b64: string, to = 'media', data: unknown = {}): Promise<Res> =>
  page.evaluate(async ([n, file, list, fields]) => {
    const form = new FormData()
    form.append('file', new Blob([Uint8Array.from(atob(file), (c) => c.charCodeAt(0))], { type: 'image/png' }), n)
    form.append('_payload', fields)
    const r = await fetch('/api/' + list, { method: 'POST', body: form })
    return { ok: r.ok, status: r.status, body: await r.json() } as never
  }, [name, b64, to, JSON.stringify(data)] as const)

/**
 * A step on a screen of staff, by finger: a tap opens it, a second one does it. Gives back what the site says about it: at
 * the top of the screen that comes anew, or beside the button when nothing has changed.
 */
async function press(page: Page, button: string, fill: (form: Locator) => Promise<unknown> = async () => {}): Promise<string> {
  const step = page.locator('.ko-step', { has: page.locator('form button', { hasText: new RegExp(`^${button}$`) }) }).first(), shut = step.locator('xpath=ancestor-or-self::details[not(@open)]')
  // Some of them lie in a part of the screen that is closed itself.
  while (await shut.count()) await shut.first().locator('> summary').tap()
  await fill(step.locator('form'))
  const anew = page.waitForEvent('load', { timeout: 20000 }).then(() => true, () => false), no = step.locator('.ko-no:not(:empty)')
  await step.getByRole('button', { name: button, exact: true }).tap()
  return (await Promise.race([anew, no.waitFor({ timeout: 20000 }).then(() => false, () => false)])) ? page.locator('.ko-said').innerText() : no.innerText()
}
/** These may stand there at once: they send nothing, end nothing, and write to nobody but the house itself and the buyer whose order somebody takes. */
const AT_ONCE = ['I take this order', 'The piece is with me, I take this order', 'Show the PAN', 'Ask Razorpay now', '30 minutes more', 'Send a test mail', 'Run it now', 'Compare']
/** A screen for staff on a phone: nothing sticks out at the side, everything to press has room for a finger, no single tap sells, sends or ends anything, and the accessibility engine finds nothing in it. */
async function easyByFinger(page: Page, name: string, fail: (m: string) => void) {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const { across, small, buttons } = await page.evaluate(() => {
      const seen = (e: Element) => e.checkVisibility() && e.getClientRects().length > 0, room = (e: Element) => e.getBoundingClientRect()
      return {
        across: document.documentElement.scrollWidth,
        small: [...document.querySelectorAll('.ko summary, .ko button, .ko .ko-pick, .ko .ko-link, .ko input:not([type="checkbox"], [type="radio"]), .ko select, .ko textarea')].filter((e) => seen(e) && (room(e).height < 44 || room(e).width < 44)).map((e) => `${e.textContent || e.getAttribute('name')} ${Math.round(room(e).width)} × ${Math.round(room(e).height)}`),
        buttons: [...document.querySelectorAll('.ko form button')].filter(seen).map((e) => e.textContent ?? ''),
      }
    })
    if (across > width) fail(`${name} is ${across} pixels wide on a phone of ${width}`)
    if (small.length) fail(`${name} has no room for a finger on a phone of ${width}: ${small.slice(0, 4).join('; ')}`)
    if (buttons.some((b) => !AT_ONCE.includes(b))) fail(`${name}: one tap is enough for “${buttons.filter((b) => !AT_ONCE.includes(b)).join('”, “')}”`)
  }
  const { violations } = await new AxeBuilder({ page }).include('.ko').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  for (const v of violations) fail(`${name}: ${v.id} (${v.impact}): ${v.help}. ${v.nodes.slice(0, 2).map((x) => x.target.join(' ')).join('; ')}`)
}

/**
 * What staff do with a piece that has been paid, by finger on a phone, until it has arrived (27.3, 2). `page` is signed in,
 * and as big as a phone. The order needs a PAN, goes by courier, nobody has taken it, and it was paid on an earlier day:
 * nothing leaves the house on the day of payment. The checks of online buying make such an order and call this.
 */
export async function staffWalk(page: Page, base: string, order: number, fail: (m: string) => void, shotsDir?: string) {
  const now = page.locator('.ko-now :is(li, h2 + p)').first(), state = () => page.locator('.ko-head .ko-state').innerText()
  const step = async (button: string, says: RegExp, then: string, next: RegExp, fill?: (form: Locator) => Promise<unknown>) => {
    const said = await press(page, button, fill), stands = await state(), what = await now.innerText()
    if (!says.test(said)) fail(`After “${button}” staff read “${said}”`)
    if (stands !== then) fail(`After “${button}” the order stands at “${stands}” and not at “${then}”`)
    if (!next.test(what)) fail(`After “${button}” the first thing to do is “${what}”`)
  }
  page.on('pageerror', (e) => { if (isBreak(e)) fail(`The screen of an order breaks in the browser: ${String(e)}`) })
  await page.goto(`${base}/admin/collections/orders/${order}`)
  if (!(await now.innerText()).includes('Take it out of the showcase')) fail(`On a new order the first thing to do is “${await now.innerText()}”`)
  await easyByFinger(page, 'A new order', fail)
  if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-order-phone.png` })
  await step('The piece is with me, I take this order', /^You look after this order/, 'Paid', /PAN/)

  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Show the PAN', exact: true }).tap()])
  if (!/\b[A-Z]{5}[0-9]{4}[A-Z]\b/.test(await page.locator('body').innerText())) fail('The page of the PAN does not show it')
  await Promise.all([page.waitForEvent('load'), page.getByRole('link', { name: 'Back to the order' }).tap()])
  if (/\b[A-Z]{5}[0-9]{4}[A-Z]\b/.test(await page.locator('body').innerText())) fail('The PAN stands on the screen of the order')
  await step('PAN checked', /date of birth has been deleted/, 'Paid', /^Write the bill and send it/)
  await step('I am packing this', /can only ask to cancel/, 'Paid', /^Write the bill and send it/)
  await step('The courier has the parcel', /^The buyer gets an e-mail/, 'Sent', /./, async (form) => {
    const box = (name: string) => form.locator(`[name="${name}"]`), full = (await form.innerText()).match(/The full amount: ₹([\d,.]+?)\.?\s/)?.[1] ?? ''
    for (const [name, value] of Object.entries({ billNumber: 'V-1', billDate: indiaDate(new Date()), courier: 'Test Courier', tracking: 'TC-1', seal: 'S-1', declared: '1000' })) await box(name).fill(value)
    if (!(await box('huid').inputValue())) await box('huid').fill('AB12CD')
    await box('how').first().check(); await box('panOnBill').check(); await box('film').check()
    // Whoever declares less than the full amount cannot even send this off.
    if (await form.evaluate((f) => (f as HTMLFormElement).checkValidity())) fail('A parcel can be given to the courier for less than its full value')
    await box('declared').fill(full)
    if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-order-send-phone.png` })
  })
  await step('Delivered', /^Done\. The buyer can return the piece until/, 'Delivered', /./, async (form) => { await form.locator('[name="day"]').fill(indiaDate(new Date())); await form.locator('[name="proof"]').check() })
  await easyByFinger(page, 'An order that has arrived', fail)
}

/** The journeys staff make in the admin, driven through the real screens and the same API the screens use. */
export async function adminJourneys(base: string, admin: Who, shotsDir?: string, stores?: Stores) {
  await check('admin-journeys', 'Admin journeys: sign in, enquiry, upload, blocked publish, publish, edit, preview, restore, unpublish, consent', async ({ fail, note }) => {
    const browser = await openChromium()
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    // Whoever is asked for a picture, a font or a script by these screens learns who works here, and when. Nobody is.
    const strangers = new Set<string>()
    await ctx.route((u) => /^https?:$/.test(u.protocol) && !['localhost', '127.0.0.1', new URL(base).hostname].includes(u.hostname), (r) => { strangers.add(new URL(r.request().url()).hostname); return r.abort() })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    const text = async (path: string) => (await fetch(base + path)).text()

    // 1. A visitor sends a consultation request from the public form, in a browser.
    await page.goto(base + '/contact')
    await page.locator('#enquire-form button[type="submit"]').click()
    if (!page.url().endsWith('/contact')) fail('An empty enquiry form was sent')
    await page.fill('#enquire-form [name="name"]', 'Verification Visitor')
    await page.fill('#enquire-form [name="phone"]', '+91 90000 00000')
    await page.fill('#enquire-form [name="message"]', 'A consultation about a ring.')
    await page.waitForTimeout(2300) // a person takes at least this long; faster is stored with a note
    await page.locator('#enquire-form button[type="submit"]').click()
    await page.locator('#enquire-form .sent').waitFor({ timeout: 8000 }).catch(() => fail('The visitor was not told the request arrived'))
    // Without JavaScript the browser is sent to an address that thanks. The words are in every form, hidden: what counts is whether they show.
    const thanked = (html: string) => /<div class="sent empty"(?![^>]*\shidden)/.test(html)
    const plain = await fetch(base + '/enquire', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ name: 'Plain Visitor', phone: '+91 90000 00002', context: 'Enquiry: Three stone engagement ring in rose gold with sapphires' }) })
    if (plain.status !== 303 || !thanked(await text((plain.headers.get('location') ?? '/contact').replace(base, '')))) fail('The address a visitor is sent to after a request does not thank them when it is read without JavaScript')
    if (thanked(await text('/contact?sent=1')) || thanked(await text(`/contact?sent=${Date.now()}.${'0'.repeat(32)}`))) fail('An address anybody can type thanks a visitor for a request that was never sent')
    const send = (data: Record<string, string>) => fetch(base + '/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(data) })
    if ((await send({ name: '', phone: 'abc' })).status !== 400) fail('A request without a name was not sent back')
    if ((await send({ name: 'Hidden Field', phone: '+91 90000 00001', website: 'x' })).status !== 200) fail('A request with the hidden field filled in was turned away; it should be stored, with a note for staff')

    // 2. Staff sign in through the real sign-in screen and see it on the dashboard.
    await signIn(page, base, admin)
    await page.goto(base + '/admin')
    const dash = page.locator('.kd')
    await dash.waitFor({ timeout: 20000 })
    const seen = await dash.innerText()
    if (!seen.includes('Verification Visitor')) fail('The new enquiry is not on the dashboard')
    if (seen.includes('Hidden Field') || !/1 more may not be from a person/.test(seen)) fail('The dashboard does not keep the doubtful request apart')
    if (shotsDir) { fs.mkdirSync(shotsDir, { recursive: true }); await page.screenshot({ path: `${shotsDir}/admin-dashboard-desktop.png` }) }
    const call = callFrom(page), upload = uploadFrom(page)

    const requests = await call('GET', '/api/enquiries?limit=10')
    const names = (requests.body.docs ?? []).map((d: { name: string }) => d.name)
    if (!names.includes('Verification Visitor')) fail('The request sent from the contact page was not stored')
    if (names.some((n: string) => !n)) fail('A request without a name was stored')
    if (!(requests.body.docs ?? []).find((d: { name: string; doubt?: string }) => d.name === 'Hidden Field' && d.doubt)) fail('The request with the hidden field filled in was not stored with a note for staff')

    // On a phone the request itself offers the ways to answer it.
    const asked = (requests.body.docs ?? []).find((d: { name: string }) => d.name === 'Verification Visitor')
    if (asked) {
      await page.setViewportSize({ width: 390, height: 844 })
      // A request about a piece with a long name stays within its card on the first screen, and the list has no remark about one without.
      await page.goto(base + '/admin')
      const beyond = await page.locator('.kd-card').filter({ hasText: 'New enquiries' }).evaluate((card) => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...card.querySelectorAll('li a, li span')].map((e) => e.getBoundingClientRect().right - card.getBoundingClientRect().right)))
      if (beyond > 0) fail(`A request on the dashboard reaches ${Math.round(beyond)} pixels beyond its card on a phone`)
      await page.goto(base + '/admin/collections/enquiries')
      const remark = await page.locator('tr', { hasText: 'Verification Visitor' }).locator('.cell-doubt').innerText({ timeout: 20000 })
      if (remark.trim()) fail(`The list of requests says “${remark}” about a request without a remark`)
      await page.goto(base + `/admin/collections/enquiries/${asked.id}`)
      const ways = page.locator('.kd-answer a')
      await ways.first().waitFor({ timeout: 20000 })
      const links = await ways.evaluateAll((all) => all.map((a) => a.getAttribute('href')))
      if (links.join(' ') !== 'tel:+919000000000 https://wa.me/919000000000') fail('A request does not offer to call or write to the visitor: ' + links.join(' '))
      if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-enquiry-phone.png` })
      // A right number is dialled as soon as it stands in its box, also before it is saved.
      await page.locator('#field-rightPhone').fill('090000 00001')
      if (!(await page.locator('.kd-answer a[href="tel:+919000000001"]').waitFor({ timeout: 10000 }).then(() => true, () => false))) fail('A request with a right number still calls ' + (await ways.first().getAttribute('href')))
      // The box for the day stands beneath the tick at once, also where the line is slow or gone for a moment.
      await page.context().setOffline(true)
      await page.locator('#field-doNotUse').click()
      if (!(await page.locator('#field-goesOn').waitFor({ timeout: 10000 }).then(() => true, () => false))) fail('A request that is ticked as not used any more has no box for the day on which it goes')
      await page.context().setOffline(false)
      // Somebody asks what the house holds about them. A look by their number finds the request, writes the answer, and leaves nothing of it in the address.
      await page.goto(base + '/admin')
      await page.getByRole('link', { name: 'Look for a person' }).click()
      await page.getByLabel('Name, telephone number or e-mail address').fill('090000-00000')
      await page.getByRole('button', { name: 'Look', exact: true }).click()
      const letter = await page.locator('.kd-letter').innerText({ timeout: 20000 }).catch(() => ''), wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (!/^Dear Verification Visitor,/.test(letter) || !/\n• Your request of \d+ \w+ \d{4} at \d+:\d\d [ap]m, with your name, your phone number/.test(letter)) fail('A look for a person by their number does not write the answer to them: ' + (letter || 'nothing was found').slice(0, 300))
      if (!page.url().endsWith('/admin/collections/enquiries/look')) fail(`After a look for a person the address is ${page.url()}`)
      if (wide > 0) fail(`What a look for a person has found is ${wide} pixels wider than a phone`)
      if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-look-phone.png`, fullPage: true })
      // They want no more to do with it: the request asks nobody for a reply any more.
      const marked = await call('PATCH', `/api/enquiries/${asked.id}`, { doNotUse: true })
      await page.goto(base + '/admin')
      if (!marked.ok || (await page.locator('.kd').innerText({ timeout: 20000 })).includes('Verification Visitor')) fail('A request that is not used any more still waits for a reply on the first screen')
      await page.setViewportSize({ width: 1280, height: 900 })
    }

    // 3. Upload a photograph with nothing filled in, and try to publish a piece that shows it.
    const up = await upload('verification-ring.png', png.toString('base64'))
    const mediaId = up.body.doc?.id
    if (!mediaId) return fail('Upload failed: ' + JSON.stringify(up.body).slice(0, 300))
    const blocked = await call('POST', '/api/pieces', { name: 'Journey piece', slug: 'journey-piece', images: [{ image: mediaId }], _status: 'published' })
    const why = JSON.stringify(blocked.body)
    if (blocked.ok) fail('A piece was published with an image that has no alt text or provenance')
    else if (!/Alt text is missing/.test(why) || !/Provenance is not set/.test(why)) fail('The refusal did not say what was missing: ' + why.slice(0, 300))
    await page.goto(base + '/admin')
    await page.locator('.kd').waitFor({ timeout: 20000 })
    if (!(await page.locator('.kd').innerText()).includes('verification-ring')) fail('The incomplete image is not listed on the dashboard')

    /** Saves what stands on the upload screen, and gives the number of the new entry or what the admin says instead. A message is gone after a few seconds. */
    const save = async (list: string) => {
      let said = ''
      await page.locator('#action-save').click()
      const id = () => page.url().match(new RegExp(`/${list}/(\\d+)`))?.[1]
      await until(async () => id() || (said = (await page.locator('[data-sonner-toast][data-type="error"]').allInnerTexts()).join(' | ').replace(/\s+/g, ' ')), 40000, 150)
      return { id: id(), said: said.slice(0, 300) || 'it says nothing' }
    }
    // A photograph as a phone makes it, through the upload screen itself: large, lying on its side, with a day typed the Indian way.
    const photograph = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#8a6a2c', noise: { type: 'gaussian', mean: 128, sigma: 25 } } }).withMetadata({ orientation: 6 }).jpeg({ quality: 88 }).toBuffer()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + '/admin/collections/media/create')
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'IMG 2031.jpg', mimeType: 'image/jpeg', buffer: photograph })
    await page.fill('#field-alt', 'A ring on a table')
    await page.locator('label[for="field-provenance-original"]').click()
    // Payload forgets to ask for the boxes beneath a choice that is made just before the answer to an earlier question. The next change brings them.
    if (!(await page.locator('#field-source').waitFor({ timeout: 8000 }).then(() => true, () => false))) { note('On the upload screen the boxes beneath “Original” came only after another change.'); await page.fill('#field-alt', 'A ring on a wooden table') }
    await page.fill('#field-source', 'Verification')
    await page.locator('#field-takenOn input').fill('05/03/2026')
    await page.keyboard.press('Escape')
    const taken = await save('media')
    if (!taken.id) fail('A photograph chosen on the upload screen could not be saved: ' + taken.said)
    else {
      const { body: own } = await call('GET', `/api/media/${taken.id}`)
      if (!String(own.takenOn).startsWith('2026-03-05')) fail(`A day typed as 05/03/2026 was kept as ${own.takenOn}`)
      if (!(own.height > own.width) || own.mimeType !== 'image/webp') fail(`The photograph was kept as ${own.width} × ${own.height}, ${own.mimeType}, and not upright in the format of the site`)
      if (!own.readyToPublish) fail('A photograph with all its details is not ready to appear')
      // A page shows it through the image service, which refuses an address that is not exactly as it expects.
      const at = new URL(own.url, base), drawn = await fetch(`${base}/_next/image?url=${encodeURIComponent(at.pathname + at.search)}&w=640&q=75`)
      if (!drawn.ok) fail(`A photograph from the upload screen cannot be shown on a page: the image service answers ${drawn.status} for ${at.pathname}${at.search}`)
      if (stores) {
        const left = [...stores.files.keys()].filter((name) => name.includes('IMG'))
        if (!left.length) fail('The photograph did not reach the storage')
        if (left.some((name) => !name.endsWith('.webp'))) fail('The file from the phone, with the place and hour it was taken, is still in the storage: ' + left.join(', '))
        await call('DELETE', `/api/media/${own.id}`)
        // Its files go a moment after the answer.
        const after = () => [...stores.files.keys()].filter((name) => name.includes('IMG'))
        if (!(await until(async () => !after().length, 5000, 100))) fail('A deleted photograph is still in the storage: ' + after().join(', '))
        note(`A photograph of ${(photograph.length / 1048576).toFixed(1)} MB went from the upload screen of a phone to a stand-in for the storage. ${left.length} files of the site's own remained, the phone's file did not, and deleting it left nothing.`)
      }
    }

    // A film from the same phone. The place and the hour that the phone wrote into it stay there, and it plays as before.
    const film = fs.readFileSync('tests/films/plays.mp4'), says = (b: Buffer) => /\+10\.0000|2026-01-02|loci|\xa9xyz/.test(b.toString('latin1'))
    await page.goto(base + '/admin/collections/media/create')
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'IMG 2032.mp4', mimeType: 'video/mp4', buffer: film })
    await page.fill('#field-alt', 'The bench')
    const filmed = await save('media')
    if (!filmed.id) fail('A film chosen on the upload screen could not be saved: ' + filmed.said)
    else {
      const { body: own } = await call('GET', `/api/media/${filmed.id}`)
      const kept = Buffer.from(await page.evaluate(async (src) => btoa(Array.from(new Uint8Array(await (await fetch(src)).arrayBuffer()), (c) => String.fromCharCode(c)).join('')), own.url), 'base64'), look = await lookInto(async (at, length) => kept.subarray(at, at + length), kept.length)
      if (kept.length !== film.length || !look?.readable) fail(`A film of ${film.length} bytes was kept with ${kept.length}, and ${look?.readable ? 'can' : 'cannot'} be read`)
      if (!says(film) || says(kept) || look?.patches.length || (await look?.tells())) fail('A film from the upload screen still says where or when it was taken')
      const played = await page.evaluate(async (src) => {
        const v = document.body.appendChild(Object.assign(document.createElement('video'), { muted: true, src }))
        await new Promise((ok) => { v.onloadeddata = ok; v.onerror = ok })
        const length = v.duration
        if (v.error) return { length, at: 0, ended: false }
        v.currentTime = 1.7; await new Promise((ok) => { v.onseeked = ok })
        const at = v.currentTime
        await v.play(); await new Promise((ok) => { v.onended = ok; setTimeout(ok, 10000) })
        return { length, at, ended: v.ended }
      }, own.url)
      if (played.length !== 3 || played.at !== 1.7 || !played.ended) fail(`A film of three seconds from the upload screen does not play as it did: ${JSON.stringify(played)}`)
      if (stores && ![...stores.files].some(([name, f]) => name.endsWith('IMG 2032.mp4') && f.data.equals(kept))) fail('The browser did not send the film straight into the storage')
      await call('DELETE', `/api/media/${own.id}`)
      note(`A film from the upload screen of a phone left its place and its hour behind${stores ? ' before it was sent' : ''}. It has the same length, plays, and can be wound on.`)
    }
    // A film that the browser cannot clean is refused, and says what to do.
    await page.goto(base + '/admin/collections/media/create')
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'IMG 2033.webm', mimeType: 'video/webm', buffer: fs.readFileSync('tests/films/place.webm') })
    await page.fill('#field-alt', 'The bench')
    const refused = await save('media')
    if (refused.id || !refused.said.includes('This film still says where it was taken, so nothing was saved. Save it anew in a film programme, as MP4 and without its location, then upload that one.')) fail(`A film that says where it was taken is ${refused.id ? 'kept' : 'refused with other words: ' + refused.said}`)
    if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-film-refused-phone.png` })
    if (stores && [...stores.files.keys()].some((name) => name.includes('IMG 2033'))) fail('A film that was refused is still in the storage')

    // A signed paper on the same phone. The browser sends it straight into the locked store, with a permission for this one file.
    if (stores) {
      const sent: string[] = [], hear = (r: { method: () => string; url: () => string; headers: () => Record<string, string> }) => { if (r.method() === 'PUT' && r.url().startsWith(stores.base)) sent.push(`${r.headers()['x-vercel-blob-access']} ${r.headers().authorization}`) }
      page.on('request', hear)
      await page.goto(base + '/admin/collections/documents/create')
      await page.locator('input[type="file"]').first().setInputFiles({ name: 'signed on a phone.pdf', mimeType: 'application/pdf', buffer: pdf('nobody has signed this') })
      await page.locator('#field-kind .rs__control').click()
      await page.getByRole('option', { name: 'Consent' }).click()
      if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-paper-phone.png` })
      const kept = await save('documents'), lies = (store: Map<string, unknown>) => [...store.keys()].filter((name) => name.includes('signed on a phone'))
      page.off('request', hear)
      if (!kept.id) fail('A signed paper chosen on the upload screen could not be saved: ' + kept.said)
      else {
        if (lies(stores.locked).length !== 1 || lies(stores.files).length) fail(`A signed paper from the upload screen lies ${lies(stores.locked).length} times in the locked store and ${lies(stores.files).length} times in the open one`)
        if (sent.length !== 1 || !/^private Bearer vercel_blob_client_/.test(sent[0])) fail('The browser sent a signed paper with something else than a permission for this one file: ' + (sent.join(', ').slice(0, 60) || 'it sent none itself'))
        await call('DELETE', `/api/documents/${kept.id}`)
        if (!(await until(async () => !lies(stores.locked).length, 5000, 100))) fail('A deleted paper is still in the locked store')
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 })

    // A choice made a tenth of a second before the answer to the change before it arrives. The boxes that go with it still come.
    await page.goto(base + '/admin/collections/media/create')
    await page.locator('form[data-form-ready="true"]').first().waitFor()
    let there = () => {}, go = () => {}
    const waiting = new Promise<void>((done) => { there = done }), pressed = new Promise<void>((done) => { go = done })
    await page.route('**/admin/**', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      const answer = await route.fetch()
      there(); await pressed; await route.fulfill({ response: answer })
    })
    await page.fill('#field-alt', 'A ring on a table'); await waiting
    await page.locator('label[for="field-provenance-ai-extended"]').click(); await page.waitForTimeout(100); go()
    await page.locator('#field-aiTool').waitFor({ timeout: 15000 }).catch(() => fail('A choice made just before an answer of the site arrives is overlooked: the boxes that go with “AI-extended” do not come'))
    await page.unrouteAll({ behavior: 'ignoreErrors' })

    // Two photographs at once, one of them too large. It is refused with its reason, and only the other is counted as saved.
    const two = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-two-')), small = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer()
    fs.writeFileSync(two + '/heavy-one.jpg', Buffer.concat([small, Buffer.alloc(LIMITS.photograph * MB)])); fs.writeFileSync(two + '/light-one.jpg', small)
    await page.goto(base + '/admin/collections/media')
    // On a busy machine the button is there a while before the script that answers it.
    const button = page.getByRole('button', { name: /upload several/i }), chosen = page.locator('dialog input[type="file"]').first()
    await until(async () => { await button.click({ timeout: 2000 }).catch(() => {}); return chosen.waitFor({ state: 'attached', timeout: 2000 }).then(() => true, () => false) }, 40000, 100)
    await chosen.setInputFiles([two + '/heavy-one.jpg', two + '/light-one.jpg'])
    await page.locator('dialog').getByText('heavy-one').first().waitFor()
    await page.locator('dialog').getByRole('button', { name: /^(save|upload)/i }).last().click()
    const heard = new Set<string>()
    await until(async () => { for (const t of await page.locator('[data-sonner-toast]').allInnerTexts()) heard.add(t.replace(/\s+/g, ' ')); return [...heard].some((t) => /Failed to save|Successfully saved/.test(t)) }, 40000, 150)
    await page.waitForTimeout(600); for (const t of await page.locator('[data-sonner-toast]').allInnerTexts()) heard.add(t.replace(/\s+/g, ' '))
    const said = [...heard].join(' | ')
    if (!/Successfully saved 1 file/.test(said) || !/Failed to save 1 file/.test(said) || !said.includes(`The largest that can be uploaded has ${LIMITS.photograph} MB.`)) fail('Of two photographs one was too large, and the admin says: ' + (said || 'nothing'))
    const list = await call('GET', '/api/media?where[filename][like]=-one&depth=0'), arrived = (list.body.docs ?? []) as { id: number; filename: string }[]
    if (arrived.map((m) => m.filename).join() !== 'light-one.webp') fail('Of two photographs at once, one of them too large, the library has: ' + arrived.map((m) => m.filename).join(', '))
    for (const m of arrived) await call('DELETE', `/api/media/${m.id}`)
    fs.rmSync(two, { recursive: true, force: true })

    // 4. Complete the image, publish, and see the piece live.
    await call('PATCH', `/api/media/${mediaId}`, { alt: 'A ring on a bench', provenance: 'original', source: 'Verification', takenOn: '2026-01-01' })
    const made = await call('POST', '/api/pieces', { name: 'Journey piece', slug: 'journey-piece', images: [{ image: mediaId }], _status: 'published' })
    const id = made.body.doc?.id
    if (!id) return fail('Publishing failed after the image was completed: ' + JSON.stringify(made.body).slice(0, 300))
    if (!(await until(async () => (await text('/shop')).includes('Journey piece'), 15000, 500))) fail('The published piece did not appear on /shop within 15 seconds')

    // 5. Edit it on the real edit screen and publish the change.
    await page.goto(base + `/admin/collections/pieces/${id}`)
    const name = page.locator('#field-name')
    await name.waitFor({ timeout: 20000 })
    await name.fill('Journey piece, edited')
    await page.locator('#action-save').click()
    const edited = await until(async () => (await text('/shop/journey-piece')).includes('Journey piece, edited'), 20000, 700)
    if (!edited) fail('An edit published from the edit screen did not reach the live page within 20 seconds')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + `/admin/collections/pieces/${id}`)
    await page.locator('#field-name').waitFor({ timeout: 20000 })
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fail('The piece edit screen scrolls sideways on a phone')
    // The first look on a phone is for the boxes: on a page that keeps earlier versions, and on one that keeps none.
    for (const wrong of await headOfScreen(page, true)) fail(`At the head of a piece on a phone: ${wrong}`)
    await page.goto(base + '/admin/globals/gold-rate'); await page.locator('#field-rate22').waitFor({ timeout: 20000 })
    for (const wrong of await headOfScreen(page, false)) fail(`At the head of the gold rate on a phone: ${wrong}`)
    if (shotsDir) { await page.screenshot({ path: `${shotsDir}/admin-edit-phone.png` }); await page.goto(base + '/admin'); await page.locator('.kd').waitFor(); await page.screenshot({ path: `${shotsDir}/admin-dashboard-phone.png` }) }
    // Payload itself shows what is wrong with a box only on a wide screen. Here the name is missing, so nothing is saved.
    await page.goto(base + '/admin/collections/authors/create'); await page.locator('form[data-form-ready="true"]').first().waitFor()
    await page.locator('#action-save').click()
    if (!(await page.locator('.field-error').first().waitFor({ timeout: 15000 }).then(() => true, () => false))) fail('On a phone the edit screen does not say what is wrong with a box')
    await page.setViewportSize({ width: 1280, height: 900 })

    // 6. The image is in use: it cannot be deleted, and the library says where it is used.
    await page.goto(base + '/admin')
    const del = await call('DELETE', `/api/media/${mediaId}`)
    if (del.ok) fail('An image in use on a published piece was deleted')
    const usage = await call('GET', `/api/media/${mediaId}/usage`)
    if (!usage.body.used?.some((u: { area: string }) => u.area === 'pieces')) fail('The usage view does not list the piece that shows the image')
    if (![401, 403].includes((await fetch(base + `/api/media/${mediaId}/usage`)).status)) fail('The usage view answers people who are not signed in')

    // 7. Draft and preview: a draft change is seen only in preview, and only by someone signed in.
    await call('PATCH', `/api/pieces/${id}?draft=true`, { name: 'Journey piece, draft wording', _status: 'draft' })
    if ((await text('/shop/journey-piece')).includes('draft wording')) fail('A draft change is visible on the live page')
    if ((await fetch(base + '/preview?path=/shop/journey-piece', { redirect: 'manual' })).status !== 401) fail('Preview opens for people who are not signed in')
    await page.goto(base + '/preview?path=/shop/journey-piece')
    if (!(await page.locator('h1').innerText()).includes('draft wording')) fail('Preview does not show the draft')
    if (!(await page.locator('.previewbar').isVisible())) fail('Preview does not say that it is a preview')
    await page.locator('.previewbar a').click()
    await page.waitForLoadState('load')
    if ((await page.locator('h1').innerText()).includes('draft wording')) fail('Leaving preview still shows the draft')
    // The same for a piece that was never published, which visitors are told is not there. It is shown once, and not loaded again and again.
    const unborn = await call('POST', '/api/pieces?draft=true', { name: 'Journey piece, never published', slug: 'journey-never-published', _status: 'draft' }), nowhere = '/shop/journey-never-published'
    let loads = 0
    const loaded = () => { loads++ }
    page.on('load', loaded)
    await page.goto(base + '/preview?path=' + nowhere)
    if (!(await page.locator('h1').innerText()).includes('never published')) fail('Preview does not show a piece that was never published')
    await page.waitForTimeout(3000)
    page.off('load', loaded)
    if (loads > 2) fail(`The preview of a piece that was never published was loaded ${loads} times in three seconds`)
    const others = (await ctx.cookies()).filter((c) => c.name !== 'payload-token').map((c) => `${c.name}=${c.value}`).join('; ')
    if (!others.includes('kirthi-preview') || (await fetch(base + nowhere, { headers: { cookie: others } })).status !== 404) fail('Whoever has the cookies of the preview, and is not signed in, sees a piece that was never published')
    await page.locator('.previewbar a').click()
    await page.waitForLoadState('load')
    if (await page.locator('.previewbar').isVisible()) fail('The preview of a piece that was never published cannot be left')
    await call('DELETE', `/api/pieces/${unborn.body.doc?.id}`)

    // 8. Restore the first version, then unpublish.
    await page.goto(base + '/admin')
    const versions = await call('GET', `/api/pieces/versions?where[parent][equals]=${id}&sort=createdAt&limit=20`)
    const first = versions.body.docs?.find((v: { version: { name: string; _status: string } }) => v.version.name === 'Journey piece' && v.version._status === 'published')
    if (!first) fail('The version history does not hold the first published version')
    else {
      const restored = await call('POST', `/api/pieces/versions/${first.id}`)
      if (!restored.ok) fail('Restoring a version failed: ' + JSON.stringify(restored.body).slice(0, 200))
      const back = await call('GET', `/api/pieces/${id}?draft=true`)
      if (back.body.name !== 'Journey piece') fail(`After restoring, the name is “${back.body.name}”`)
    }
    // Payload's own button asks first whether the piece has been sold. Whoever only wants to hide it does that on the tab beside it.
    const sold = await call('PATCH', `/api/pieces/${id}`, { _status: 'draft' })
    if (sold.ok || !JSON.stringify(sold.body).includes('Has it been sold?')) fail('A free piece came off the site without a question whether it has been sold')
    await page.goto(base + `/admin/collections/pieces/${id}/now`)
    // The first press opens the step and says what it does, the second one does it.
    const hide = page.locator('.ko-step', { hasText: 'Take it off the site' })
    if (await hide.getByRole('button').isVisible()) fail('One press is enough to take a piece off the site')
    await hide.locator('summary').click()
    await hide.getByRole('button', { name: 'Take it off the site' }).click()
    await page.getByText('The piece is off the site. Nothing has been sold.').waitFor({ timeout: 20000 }).catch(() => fail('Nobody is told that the piece is off the site'))
    const gone = await until(async () => (await fetch(base + '/shop/journey-piece')).status === 404 && !(await text('/shop')).includes('Journey piece'), 20000, 700)
    if (!gone) fail('An unpublished piece is still on the site after 20 seconds')

    // 9. A bridal story cannot be published without consent. When the client takes it back, one button on a phone takes the page and its photograph off the site.
    const story = await call('POST', '/api/bridal-stories', { title: 'Journey story', _status: 'published' })
    if (story.ok) fail('A bridal story was published without recorded consent')
    const paper = await upload('verification-consent.png', png.toString('base64'), 'documents', { title: 'Verification consent', kind: 'Consent' })
    const hero = await upload('verification-bride.png', png.toString('base64'), 'media', { alt: 'A bracelet', provenance: 'original', source: 'Verification', takenOn: '2026-01-01' })
    const told = await call('POST', '/api/bridal-stories', { title: 'Journey story', hero: hero.body.doc?.id, consent: { confirmed: true, document: paper.body.doc?.id }, _status: 'published' })
    if (!told.ok) fail('A story with its consent could not be published: ' + JSON.stringify(told.body).slice(0, 300))
    else {
      const address = '/brides/' + told.body.doc.slug, file = new URL(hero.body.doc.url, base).pathname
      const there = async () => [(await fetch(base + address)).status, (await fetch(base + file)).status].join(' ')
      // There is no page /brides until the house publishes one, so the two lists that name every page are asked.
      const listed = async () => (await text('/sitemap.xml')).includes(address) && (await text('/llms.txt')).includes(address)
      if (!(await until(async () => (await there()) === '200 200' && (await listed()), 20000, 700))) fail(`The story or its photograph is not on the site (${await there()})`)
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(base + `/admin/collections/bridal-stories/${told.body.doc.id}`)
      await page.getByRole('button', { name: 'The client no longer agrees' }).click({ timeout: 20000 })
      const card = page.locator('.kd-consent')
      if (!(await card.innerText()).includes('Take it off the site?')) fail('The button that takes a story off the site does not ask first')
      if (shotsDir) { await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shotsDir}/admin-consent-phone.png` }) }
      if ((await there()) !== '200 200') fail('The story was taken off the site before anybody said yes')
      await card.getByRole('button', { name: 'Take it off the site' }).click()
      await page.getByText('This may no longer be shown').waitFor({ timeout: 30000 }).catch(() => fail('After a story was taken off the site, its screen does not say so'))
      if (shotsDir) { await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shotsDir}/admin-consent-gone-phone.png` }) }
      if (!(await until(async () => !/200/.test(await there()) && !(await text('/sitemap.xml')).includes(address) && !(await text('/llms.txt')).includes(address), 20000, 700))) fail(`The client took back their consent, and the story or its photograph is still there (${await there()})`)
      await page.setViewportSize({ width: 1280, height: 900 })
    }

    await call('DELETE', `/api/pieces/${id}`)
    await call('DELETE', `/api/media/${mediaId}`)
    if (errors.length) fail('Script errors in the admin or site: ' + errors.slice(0, 3).join(' | '))
    if (strangers.size) fail(`The admin asks ${[...strangers].join(', ')} for something, and tells them who works here and when`)
    await browser.close()
    note('Driven through the screens: the public form, sign-in, the dashboard, the piece edit screen at desktop and phone width, preview and leaving it, also of a piece that was never published.')
    note('Driven through the same API the screens use: upload, blocked publish, publish, usage and delete guard, drafts, version restore, unpublish.')
    note('A look for a person by their number, with the answer to them, on a phone. A request that is not used any more is gone from the first screen.')
    note('A bridal story: refused without consent, published with it, and taken off the site with its photograph by the button for a client who no longer agrees, on a phone.')
  })

  await check('admin-boutique', 'The boutique on a phone: a piece held for a client, sold and back on sale, two taps for each, and no order or name for whoever looks after texts', async ({ fail, note }) => {
    const browser = await openChromium(), phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
    const page = await (await browser.newContext(phone)).newPage(), other = await (await browser.newContext(phone)).newPage()
    await signIn(page, base, admin)
    const call = callFrom(page), texts = { email: 'verification-texts@test.invalid', password: admin.password }
    const account = await call('POST', '/api/users', { ...texts, name: 'Verification Texts', role: 'contributor' })
    const picture = await uploadFrom(page)('verification-boutique.png', png.toString('base64'), 'media', { alt: 'A ring on a table', provenance: 'original', source: 'Verification', takenOn: '2026-01-01' })
    const made = await call('POST', '/api/pieces', { name: 'Boutique piece', slug: 'boutique-piece', images: [{ image: picture.body.doc?.id }], _status: 'published' }), id = made.body.doc?.id
    if (!id || !account.ok) return fail('The piece or the account for this check could not be made: ' + JSON.stringify([made.body, account.body]).slice(0, 300))
    const tab = `${base}/admin/collections/pieces/${id}/now`, state = (p: Page) => p.locator('.ko .ko-state').first().innerText()
    const step = async (p: Page, button: string, says: RegExp, then: RegExp, fill?: (form: Locator) => Promise<unknown>) => {
      const said = await press(p, button, fill), stands = await state(p)
      if (!says.test(said) || !then.test(stands)) fail(`After “${button}” the screen says “${said}”, and the piece stands at “${stands}”`)
    }
    await signIn(other, base, texts)
    const theirs = callFrom(other)
    for (const address of ['orders', 'order-events', 'complaints']) if ((await theirs('GET', `/api/${address}`)).status !== 403) fail(`Whoever looks after texts can read /api/${address}`)
    for (const address of ['orders/1/step', 'globals/selling/run', 'globals/selling/proof']) if ((await theirs('POST', `/api/${address}`)).status !== 403) fail(`Whoever looks after texts can press what stands behind /api/${address}`)

    for (const [p, who] of [[page, 'the owner'], [other, 'whoever looks after texts']] as const) {
      await p.goto(tab)
      if ((await state(p)) !== 'Free.') fail(`A piece that nobody has stands at “${await state(p)}” for ${who}`)
      await easyByFinger(p, `The tab “Sold or held” of ${who}`, fail)
    }
    if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-boutique-phone.png` })
    await page.goto(base + '/admin/globals/selling')
    if (!/^Online buying is closed\./.test(await page.locator('.ko-panel').innerText())) fail('The settings do not say that online buying is closed')
    await page.goto(base + '/admin/globals/selling/check')
    await easyByFinger(page, 'The tab “Check” of the settings', fail)

    await step(other, 'Hold for a client', /^Held for a client until/, /^Held for a client until/, async (form) => { await form.locator('[name="name"]').fill('Verification Client'); await form.locator('[name="phone"]').fill('+91 98000 00001') })
    if ((await other.locator('body').innerText()).includes('Verification Client')) fail('Whoever looks after texts reads the name of a client')
    // Everybody who may know who it is finds the hold on the first screen, and goes on from there.
    await page.goto(base + '/admin')
    const held = page.locator('.kd-card', { hasText: 'Held now' }).getByRole('link', { name: 'Boutique piece' })
    if (!(await held.innerText()).includes('for Verification Client until')) fail('The first screen does not say for whom a piece is held: ' + (await held.innerText()))
    await held.tap(); await page.waitForURL(/collections\/orders\/\d+$/, { timeout: 20000 }); await page.locator('.ko-now').waitFor()
    await easyByFinger(page, 'The screen of a hold', fail)
    if (shotsDir) await page.screenshot({ path: `${shotsDir}/admin-hold-phone.png` })
    await step(page, 'Sold to this client', /^Noted/, /^Sold in the boutique$/)
    await other.goto(tab)
    if (!/^Sold in the boutique on /.test(await state(other)) || (await other.locator('.ko form button').count())) fail(`After the sale somebody else in the boutique reads “${await state(other)}”, or can press something`)
    await step(page, 'Back on sale', /can be bought again/, /^Free again$/)
    await page.goto(tab)
    if ((await state(page)) !== 'Free.') fail(`After the sale was undone the piece stands at “${await state(page)}”`)
    note('Held by whoever looks after texts, found on the first screen, sold to this client on the screen of the hold, and put back on sale.')
    await page.goto(tab)
    await step(page, 'Take it off the site', /^The piece is off the site/, /^Free\.$/)
    await call('DELETE', `/api/users/${account.body.doc.id}`); await call('DELETE', `/api/pieces/${id}`); await call('DELETE', `/api/media/${picture.body.doc.id}`)
    note('At 320 and 390 pixels: room for a finger, nothing sticks out at the side, nothing that sells or ends anything at the first tap, and nothing for the accessibility engine to say.')
  })
}
