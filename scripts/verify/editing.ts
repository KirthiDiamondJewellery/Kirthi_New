import fs from 'node:fs'
import { devices, type BrowserContextOptions, type Page } from '@playwright/test'
import pg from 'pg'
import { check, openChromium, sleep, until } from './lib'

type Account = { email: string; password: string }
type Entry = Record<string, unknown> & { id?: number }

/**
 * What goes wrong while somebody writes in the admin, tried the way it happens: the same piece open on two screens, a link
 * pressed right after the last word, a phone without a connection, a save that is refused, a link that leads nowhere, and a
 * plan for tomorrow.
 */
export async function editingJourneys(base: string, admin: Account, env: Record<string, string>, shotsDir?: string) {
  await check('admin-editing', 'Editing in the admin: two screens, the last word, no connection, links, and a plan that is carried out', async ({ fail, note }) => {
    const browser = await openChromium(), errors: string[] = []
    let cut = false // while the check itself has taken the connection away
    if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true })
    const person = async (screen: BrowserContextOptions, who = admin) => {
      const ctx = await browser.newContext(screen), page = await ctx.newPage()
      // Every state that the menu was in is looked at, also one between two frames, which only a slow computer shows.
      await page.addInitScript(() => { new MutationObserver((seen) => { if (seen.some((s) => /nav-open.*nav-hydrated/.test(s.oldValue ?? ''))) Object.assign(window, { opened: true }) }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true }) })
      // On a slow phone the admin still asks for somebody's settings then, and nobody catches the failure of that (Payload 3.94.2). It is no fault of a script.
      page.on('pageerror', (e) => { if (!cut || !/Failed to fetch/.test(String(e))) errors.push(String(e)) })
      await page.goto(base + '/admin/login')
      await page.fill('input[name="email"]', who.email)
      await page.fill('input[name="password"]', who.password)
      await page.locator('form button[type="submit"]').click()
      await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 40000 })
      return { ctx, page }
    }
    const desk = await person({ viewport: { width: 1280, height: 900 } }), phone = await person({ ...devices['Pixel 7'], deviceScaleFactor: 1 })
    const shot = async (page: Page, name: string) => { if (shotsDir) await page.screenshot({ path: `${shotsDir}/${name}.png` }) }
    const { token } = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json()) as { token: string }
    const call = async (method: string, path: string, data?: object) => (await (await fetch(base + path, { method, headers: { authorization: `JWT ${token}`, 'content-type': 'application/json' }, body: data && JSON.stringify(data) })).json()) as { doc?: Entry } & Entry
    const made: [string, number][] = []
    const make = async (list: string, data: object) => { const { doc, ...why } = await call('POST', `/api/${list}?draft=true`, { ...data, _status: 'draft' }); if (!doc?.id) throw new Error(`Could not make an entry in ${list}: ${JSON.stringify(why).slice(0, 300)}`); made.push([list, doc.id]); return doc.id }
    const kept = (list: string, id: number) => call('GET', `/api/${list}/${id}?draft=true&depth=0`)
    const open = async (page: Page, path: string, ready: string) => { await page.goto(base + path); await page.locator(ready).first().waitFor({ timeout: 40000 }); await page.waitForLoadState('networkidle').catch(() => {}); await sleep(500) }
    const comes = (fn: () => Promise<boolean>) => until(fn, 12000, 300)

    // 1. One person has the same piece open on two screens. What the older one shows is no longer the newest.
    const two = await make('pieces', { name: 'Two screens', shortDescription: 'Morning.' })
    for (const { page } of [desk, phone]) {
      await open(page, `/admin/collections/pieces/${two}`, '#field-name')
      if (await page.evaluate(() => 'opened' in window)) fail('The menu opens by itself for a moment while a page comes up, and takes the press of whoever was quick')
    }
    await desk.page.fill('#field-shortDescription', 'Morning. An evening of work.')
    if (!(await comes(async () => (await kept('pieces', two)).shortDescription === 'Morning. An evening of work.'))) fail('What is typed on a screen is not saved by itself')
    await phone.page.fill('#field-reference', 'x')
    const line = phone.page.locator('.kd-unsaved')
    await line.waitFor({ timeout: 15000 }).catch(() => fail('The older of two screens does not say that its work was not saved'))
    const now = await kept('pieces', two)
    if (now.shortDescription !== 'Morning. An evening of work.' || now.reference) fail(`The older of two screens has written over the newer one: ${JSON.stringify([now.shortDescription, now.reference])}`)
    const whole = /^You changed this on .+ on another screen, after it was opened here\. Nothing was saved from this screen\. Copy what you have typed, open the page again and put it in there\.$/
    const said = (await phone.page.locator('.payload-toast-item').allInnerTexts()).map((t) => t.trim())
    if (!said.some((t) => whole.test(t))) fail(`The reason does not reach the screen in one piece: ${said.join(' | ')}`)
    await sleep(6000)
    if (!whole.test((await line.innerText().catch(() => '')).trim())) fail('The reason is gone while the older screen is still open')
    for (const width of [360, 820, 1440]) {
      await phone.page.setViewportSize({ width, height: 780 })
      await sleep(400)
      const wrong = await phone.page.evaluate(() => {
        const box = document.querySelector('.kd-unsaved')?.getBoundingClientRect(), bar = document.querySelector('.doc-controls')!.getBoundingClientRect()
        if (!box) return 'it is not there'
        const under = [...document.querySelectorAll('.doc-controls button, .doc-controls a')].map((b) => b.getBoundingClientRect()).filter((b) => b.width && b.left < box.right - 1 && b.right > box.left + 1 && b.top < box.bottom - 1 && b.bottom > box.top + 1)
        return under.length ? 'it lies on a button' : box.bottom > bar.bottom + 1 ? 'it runs out of the bar' : bar.height > innerHeight / 2 ? 'the bar covers more than half of the screen' : document.documentElement.scrollWidth > innerWidth + 1 ? 'the page scrolls sideways' : ''
      })
      if (wrong) fail(`The line about what is not saved, at ${width} px: ${wrong}`)
      if (width === 360) await shot(phone.page, 'admin-two-screens-phone')
    }
    await phone.page.setViewportSize({ width: 412, height: 839 })
    await phone.page.reload()
    await phone.page.locator('#field-shortDescription').waitFor({ timeout: 40000 })
    if (!(await comes(async () => (await phone.page.locator('#field-shortDescription').inputValue()) === 'Morning. An evening of work.'))) fail('Opened again, the older screen does not show the newer words')

    // 2. A link pressed right after the last word, and the way back.
    const back = () => desk.page.goBack({ timeout: 5000 }).catch(() => {}) // held while something is not saved yet
    const last = await make('pieces', { name: 'Last word' })
    await open(desk.page, `/admin/collections/pieces/${last}`, '#field-name')
    await desk.page.fill('#field-reference', 'typed last')
    await desk.page.locator('.step-nav a').last().click()
    await desk.page.waitForURL((u) => !u.pathname.endsWith(`/${last}`), { timeout: 15000 }).catch(() => fail('A link pressed right after typing does not open'))
    if (!(await comes(async () => (await kept('pieces', last)).reference === 'typed last'))) fail('The last word is lost when a link is pressed at once')
    // The list is loaded afresh, as on a phone that had thrown the page away meanwhile. It has to come back all the same.
    await open(desk.page, '/admin/collections/pieces', '.collection-list')
    await desk.page.locator(`a[href$="/pieces/${last}"]`).first().click()
    await desk.page.locator('#field-reference').waitFor({ timeout: 40000 })
    await sleep(1200)
    await desk.page.fill('#field-reference', 'typed before going back')
    await back()
    await desk.page.locator('.collection-list').waitFor({ timeout: 20000 }).catch(() => fail('Whoever goes back from an entry to its list still has the entry on the screen'))
    if (!(await comes(async () => (await kept('pieces', last)).reference === 'typed before going back'))) fail('The last word is lost when somebody goes back at once')

    // While the admin saves the last word by itself its buttons are grey. “Publish”, pressed just then, is carried out all the same.
    const button = '#action-publish, #action-save', soon = await make('pieces', { name: 'Pressed at once' })
    await open(desk.page, `/admin/collections/pieces/${soon}`, '#field-name')
    await desk.page.route(/autosave=true/, async (r) => { await sleep(1500); await r.continue() })
    await desk.page.fill('#field-shortDescription', 'Typed last, and published.')
    const grey = desk.page.locator(button)
    if (await comes(() => grey.isDisabled())) { const at = (await grey.boundingBox())!; await desk.page.mouse.click(at.x + at.width / 2, at.y + at.height / 2) }
    else fail('The buttons are not grey while the admin saves by itself, so a press on one could not be tried')
    if (!(await comes(async () => { const now = await call('GET', `/api/pieces/${soon}?depth=0`); return now._status === 'published' && now.shortDescription === 'Typed last, and published.' }))) fail('“Publish”, pressed while the admin saves by itself, does nothing and says nothing')
    await desk.page.unrouteAll({ behavior: 'ignoreErrors' }) // one may still be held back

    // 3. No connection: it is said, leaving is asked about, and what was typed is saved as soon as there is one again.
    const far = await make('pieces', { name: 'No connection' })
    await open(phone.page, `/admin/collections/pieces/${far}`, '#field-name')
    cut = true
    await phone.ctx.setOffline(true)
    await phone.page.fill('#field-reference', 'typed on the way')
    await line.waitFor({ timeout: 15000 }).catch(() => {})
    if (!/^No connection\./.test(await line.innerText().catch(() => ''))) fail('Without a connection nothing is said')
    await phone.page.locator('.step-nav a').last().click({ noWaitAfter: true })
    const stay = phone.page.getByRole('button', { name: 'Stay on this page' })
    if (await stay.waitFor({ timeout: 25000 }).then(() => true, () => false)) await stay.click()
    else fail('Whoever leaves without a connection is not asked first')
    await phone.ctx.setOffline(false)
    await phone.page.evaluate(() => window.dispatchEvent(new Event('online')))
    if (!(await comes(async () => (await kept('pieces', far)).reference === 'typed on the way'))) fail('What was typed without a connection is not saved when it is back')
    cut = false

    // 4. What was refused is not saved. On a page without drafts it can be tried again, and whoever leaves is asked. The last
    // letters before a refused “Publish” go into the draft.
    const refused = async (box: string, button: string) => {
      await desk.page.fill(box, 'Ask our concierge.')
      await desk.page.locator(button).click()
      if (!(await comes(async () => /concierge/.test((await desk.page.locator('.payload-toast-item').allInnerTexts()).join(' '))))) fail(`A word that the house does not use is not refused in ${box}`)
    }
    await open(desk.page, '/admin', '.kd')
    await desk.page.locator('.collections a[href$="/globals/facts"]').click()
    await desk.page.locator('#field-pricingBasis').waitFor({ timeout: 40000 })
    await sleep(1200)
    await refused('#field-pricingBasis', button)
    if (!(await comes(() => desk.page.locator(button).isEnabled()))) fail('“Save” cannot be pressed again after it was refused')
    // Meanwhile a colleague looks at the first screen. There a lock stands on the card of that page, without Payload's own words for it: they are broken, and run out of the window.
    const colleague = { email: 'colleague@editing.invalid', password: 'verify-editing-C1' }
    await make('users', { ...colleague, name: 'A colleague', role: 'editor' })
    const { ctx: theirs, page: first } = await person({ viewport: { width: 1440, height: 900 } }, colleague)
    await open(first, '/admin', '.kd')
    const lock = first.locator('.collections__locked').first()
    await lock.hover({ timeout: 15000 }).catch(() => fail('The first screen does not show that somebody else has a page of settings open'))
    await sleep(700)
    const words = (await lock.innerText().catch(() => '')).trim()
    if (words) fail(`Beside the lock on a card of the first screen stands “${words}”`)
    await theirs.close()
    const leave = desk.page.getByRole('button', { name: 'Leave anyway' }), asked = () => leave.waitFor({ timeout: 15000 }).then(() => true, () => false)
    await back()
    if (await asked()) await desk.page.getByRole('button', { name: 'Stay on this page' }).click()
    else fail('Whoever goes back in the browser from settings that are not saved is not asked first')
    await desk.page.locator('.step-nav a').last().click({ noWaitAfter: true })
    if (await asked()) await leave.click()
    else fail('Whoever leaves the settings after a refused “Save” is not asked first')
    await desk.page.waitForURL((u) => !u.pathname.endsWith('/facts'), { timeout: 15000 }).catch(() => fail('Whoever leaves all the same does not get away'))
    // An author in a panel beside an article: the panel has three ways out, and each of them asks.
    const author = await make('authors', { name: 'In a panel', credentials: 'Writes' }), article = await make('journal', { title: 'Opens a panel', author })
    await open(desk.page, `/admin/collections/journal/${article}`, '#field-title')
    await desk.page.locator('.tabs-field__tab-button', { hasText: 'Details' }).click()
    await desk.page.locator('#field-author .relationship--single-value__drawer-toggler').click()
    const panel = desk.page.locator('.doc-drawer'), box = panel.locator('#field-credentials')
    await box.waitFor({ timeout: 40000 })
    await sleep(1200)
    await box.fill('Typed in a panel')
    for (const [way, shut] of [['the cross', () => panel.locator('.doc-drawer__header-close').click()], ['Esc', () => desk.page.keyboard.press('Escape')], ['a press beside it', () => desk.page.mouse.click(4, 400)]] as const) {
      await shut()
      if (!(await asked())) { fail(`Whoever shuts a panel with ${way} is not asked before what was typed there is gone`); break }
      if (way === 'a press beside it') await leave.click()
      else await desk.page.getByRole('button', { name: 'Stay on this page' }).click()
      await sleep(500)
    }
    await panel.waitFor({ state: 'detached', timeout: 10000 }).catch(() => fail('A panel cannot be shut'))
    const word = await make('pieces', { name: 'Refused' })
    await open(desk.page, `/admin/collections/pieces/${word}`, '#field-name')
    // On a slow line, so that the admin's own saving finds the form busy.
    await desk.page.route(/\/api\/pieces\/\d+\?depth=0/, async (r) => { await sleep(1500); await r.continue() })
    await refused('#field-shortDescription', button)
    if (!(await comes(async () => (await kept('pieces', word)).shortDescription === 'Ask our concierge.'))) fail('What was typed right before a refused “Publish” is not in the draft')
    await desk.page.unrouteAll({ behavior: 'ignoreErrors' })

    // 5. Whoever chooses something while the site still answers about the last words gets the boxes that go with the choice.
    // Payload fetches its settings before the first question. They are held here until the choice is made. A second question waits behind the first, and is answered a little later.
    let asks = () => {}, answers = () => {}, questions = 0
    const about = new Promise<void>((r) => { asks = r }), pressed = new Promise<void>((r) => { answers = r })
    await open(desk.page, '/admin/collections/media/create', '#field-alt')
    await desk.page.route((u) => u.pathname.startsWith('/api/payload-preferences/'), async (r) => { asks(); await pressed; await r.continue() })
    await desk.page.route((u) => u.pathname.endsWith('/media/create'), async (r) => { if (r.request().method() === 'POST' && ++questions === 2) await sleep(300); await r.continue() })
    await desk.page.fill('#field-alt', 'A ring')
    await Promise.race([about, sleep(15000)])
    await desk.page.fill('#field-alt', 'A ring on a table')
    await sleep(400)
    await desk.page.locator('label[for="field-provenance-original"]').click()
    answers()
    await desk.page.locator('#field-source').waitFor({ timeout: 15000 }).catch(() => fail('“Original” is chosen right after the description, and the box for the source does not come up'))
    await desk.page.unrouteAll({ behavior: 'ignoreErrors' })

    // 6. Where a link leads is said beneath it, while it is typed.
    await open(desk.page, '/admin/globals/navigation', '.render-fields')
    await desk.page.locator('.array-field__add-row').first().click()
    const link = desk.page.locator('input[id^="field-"][id$="link"], input[id^="field-"][id$="href"]').first()
    await link.waitFor({ timeout: 15000 })
    const beneath = link.locator('xpath=ancestor::div[contains(@class,"field-type")][1]').locator('.field-description')
    for (const [typed, want] of [['/shop', /Leads to (“The Boutique”|\/shop)\./], ['/nowhere-at-all', /There is no page at \/nowhere-at-all\./], ['www.example.com/visitor', /Leads to another website, www\.example\.com\./]] as const) {
      await link.fill(typed)
      if (!(await comes(async () => want.test(await beneath.innerText().catch(() => ''))))) fail(`Beneath the link “${typed}” stands: ${(await beneath.innerText().catch(() => 'nothing')).replace(/\s+/g, ' ').slice(0, 200)}`)
    }

    // 7. A piece that has never been on the site, planned on the screen for tomorrow. Tomorrow comes, the host calls, and it is there.
    const plan = await make('pieces', { name: 'Planned for tomorrow', slug: 'planned-for-tomorrow' })
    await open(desk.page, `/admin/collections/pieces/${plan}`, '#field-name')
    await desk.page.locator('.form-submit .popup button').last().click()
    await desk.page.locator('#schedule-publish').click()
    const chosen = desk.page.locator('.schedule-publish__type .radio-input--is-selected')
    await chosen.waitFor({ timeout: 15000 })
    if ((await chosen.innerText()).trim() !== 'Publish') fail(`The window for a plan begins with “${(await chosen.innerText()).trim()}”`)
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(/,(?= \d+:)/, '')
    await desk.page.locator('.schedule-publish .date-time-picker input[type="text"], .react-datepicker__input-container input').last().fill(tomorrow)
    await desk.page.keyboard.press('Tab')
    await desk.page.locator('#scheduled-publish-save').click()
    await sleep(2500)
    await open(desk.page, '/admin', '.kd')
    if (!/Planned for tomorrow/.test(await desk.page.locator('.kd').innerText())) fail('A plan does not stand on the first screen')
    await shot(desk.page, 'admin-planned')
    if ((await fetch(base + '/shop/planned-for-tomorrow')).status !== 404) fail('A piece that is only planned is on the site already')
    const db = new pg.Client({ connectionString: env.DATABASE_URL })
    await db.connect()
    try { if (!(await db.query(`UPDATE payload_jobs SET wait_until = now() - interval '1 minute' WHERE task_slug = 'schedulePublish' AND completed_at IS NULL`)).rowCount) fail('The plan is not in the list of work to be done') } finally { await db.end() }
    const run = await fetch(base + '/api/payload-jobs/run', { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })
    if (!run.ok) fail(`The call of the host that carries out plans is answered with ${run.status}`)
    if (!(await until(async () => (await fetch(base + '/shop/planned-for-tomorrow')).status === 200 && (await (await fetch(base + '/shop')).text()).includes('Planned for tomorrow'), 15000, 500))) fail('A plan whose hour has come does not reach the site')

    for (const [list, id] of made) await call('DELETE', `/api/${list}/${id}`)
    if (errors.length) fail('Script errors in the admin: ' + [...new Set(errors)].slice(0, 3).join(' | '))
    note('Tried on two screens, one of them a phone: an older screen writes nothing and says why; the last word is kept when a link or “back” follows at once, and published when “Publish” does; without a connection, or when a save is refused, nothing is lost.')
    note('A plan was set in its window, its hour was moved to a minute ago, and the call that the host makes every ten minutes put the piece on the site.')
  })
}
