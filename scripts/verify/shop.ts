import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { webkit, type Browser, type Locator, type Page } from '@playwright/test'
import pg from 'pg'
import sharp from 'sharp'
import { mailSink } from '../../tests/mail/sink'
import { standIn } from '../../tests/razorpay/standIn'
import { check, closeWithCheck, openChromium, sleep, until, withKey } from './lib'
import { MARKERS } from './onlyHere'
import { hasWebKit } from './webkit'

type Say = (m: string) => void
type Who = { email: string; password: string }
/** What the run lends: the settings of its site, its database, the way to the server of databases, and the site once more with other settings. */
type Run = { env: Record<string, string>; database: string; sql: (statement: string) => Promise<void>; anew: (more: Record<string, string>) => Promise<() => string> }
/** What admin.ts brings: the way into the admin, and what staff do with a piece that is paid until it has arrived. */
type Staff = { signIn: (page: Page, base: string, who: Who) => Promise<void>; staffWalk: (page: Page, base: string, order: number, fail: Say, shotsDir?: string) => Promise<void> }
type Order = { id: number; token: string; state: string; holds_piece: string | null; link_id: string; payment_id: string; amount: string; number: string }

const SHOTS = 'verify-report/screens', HOUSE = 'house@test.invalid', PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
/** A form that comes back within three seconds was filled in by a machine, and is not taken. */
const A_PERSON = 3300
/** For the same buyer the site asks Razorpay once in five seconds. Until then it says what it knew. */
const ASKED_AGAIN = 5200
const NOT_YET = 'The pages of a buyer and the screens of staff are built beside this, and are not here yet.'
const notYet = () => ['src/app/(frontend)/buy/[slug]/page.tsx', 'src/components/admin/OrderView.tsx'].some((f) => readFileSync(f, 'utf8').includes('Not built yet'))

const rupees = (paise: string | number) => `₹${Math.round(Number(paise) / 100).toLocaleString('en-IN')}`
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
const plain = (html: string) => oneLine(html.slice(html.indexOf('<main')).replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’'))
const typedAs = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

// ---- The judges. Each of them is asked about a fault put in on purpose as well, and has to notice it ----
/** Each of these once, and nothing else. */
const eachOnce = (all: string[], wants: RegExp[]) => all.length === wants.length && wants.every((w) => all.filter((s) => w.test(s)).length === 1)
/** What is missing on the receipt of an order that goes to a buyer in this State, and whether its parts add up. */
function receiptFaults(text: string, { number, amount }: Order, state: string, taxes: string[]): string[] {
  const part = (name: string) => Math.round(Number(text.match(new RegExp(`(?:^|and )${name}\\b[^:\\n]*: ₹([\\d,.]*\\d)`, 'm'))?.[1].replace(/,/g, '')) * 100), sum = ['Value before GST', ...taxes].reduce((n, name) => n + part(name), 0)
  const missing = [/^RECEIPT VOUCHER$/m, new RegExp(`^Number: ${number} `, 'm'), /^Date: \d/m, /^From: Test House LLP, .*GSTIN 32ABCDE1234F1Z5$/m, /^To: Asha Verify, 12 Walk Road/m, new RegExp(`^Place of supply: ${state}`, 'm'), /^Reverse charge: no$/m, /^THE TERMS YOU AGREED TO$/m].filter((x) => !x.test(text)).map((x) => `${x} is missing`)
  return part('Received') === Number(amount) && sum === part('Received') ? missing : [...missing, `its parts are ${sum} paise, what was received ${part('Received')}, and the price ${amount}`]
}
/** What of a buyer stands in something that others read. */
const traces = (text: string, { email, typed }: Somebody, { token }: Order) => Object.entries({ 'the name': typed.name, 'the e-mail address': email, 'the telephone number': typed.phone, 'the street': typed.addressLine, 'the PAN': typed.pan, 'the address of the order': token }).filter(([, value]) => text.replace(/\s/g, '').includes(value.replace(/\s/g, ''))).map(([what]) => what)

/**
 * The house opens its shop, through the same addresses as the screens of staff. The site runs with the keys of a trial, at
 * the address that was written into it when it was built: a buyer comes back there from Razorpay. Razorpay and the mail
 * server are stand-ins within this program, so nothing leaves the machine.
 */
async function aShop(base: string, admin: Who, run: Run) {
  const port = Number(new URL(base).port), { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, SMTP_PASS } = MARKERS
  const razorpay = standIn({ now: () => new Date(), keyId: RAZORPAY_KEY_ID, keySecret: RAZORPAY_KEY_SECRET, webhookSecret: RAZORPAY_WEBHOOK_SECRET })
  const there = await razorpay.listen(port + 5), post = await mailSink(port + 6), close = () => Promise.all([there.close(), post.close()])
  try {
    const log = await run.anew({ RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, RAZORPAY_API: there.url, SMTP_HOST: '127.0.0.1', SMTP_PORT: `${post.port}`, SMTP_USER: 'house', SMTP_PASS, SMTP_FROM: 'website@test.invalid' })
    const ask = async <T>(statement: string, ...values: unknown[]) => { const c = new pg.Client({ connectionString: run.env.DATABASE_URL }); await c.connect(); try { return (await c.query(statement, values)).rows as T[] } finally { await c.end() } }
    const read = async (path: string, line = '10.88.0.1') => (await fetch(base + path, { headers: { 'x-real-ip': line } })).text()
    const json = { 'content-type': 'application/json' }, { token } = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: json, body: JSON.stringify(admin) })).json()) as { token?: string }, auth = { authorization: `JWT ${token}` }
    const save = async (path: string, data: object) => {
      const file = data instanceof FormData, r = await fetch(`${base}/api/${path}`, { method: 'POST', headers: file ? auth : { ...auth, ...json }, body: file ? data : JSON.stringify(data) }), said = await r.text()
      if (!r.ok) throw new Error(`Nothing was saved at ${path}: ${said.slice(0, 400)}`)
      return (JSON.parse(said) as { doc?: { id: number } }).doc?.id ?? 0
    }

    const shop = { streetAddress: '1 Test Road', hours: [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' }], _status: 'published' }, deepa = { email: 'deepa@test.invalid', password: `deepa-${randomBytes(8).toString('hex')}A1` }
    const kochi = await save('boutiques', { ...shop, name: 'Test House Kochi', slug: 'test-house-kochi', locality: 'Kochi', phone: '+91 98000 00001' })
    await save('boutiques', { ...shop, name: 'Test House Calicut', slug: 'test-house-calicut', locality: 'Calicut', phone: '+91 98000 00002' })
    await save('users', { ...deepa, name: 'Deepa', role: 'editor' })
    await save('globals/site-settings', { email: HOUSE })
    await save('globals/selling', { on: true, alertsTo: [HOUSE], legalName: 'Test House LLP', enquiryMonths: 13, businessForm: 'llp', companyNumber: 'AAA-0001', headOffice: '1 Test Road, Kochi 682001', gstin: '32ABCDE1234F1Z5', courierName: 'Test Courier', courierContract: 'C 1', courierLimit: 1000000, courierInsurer: 'Test Insurer' })
    let day = 0, rings = 0, people = 0
    /** From now on gold costs something else. */
    const gold = () => save('globals/gold-rate', { rate22: 11000 + (day++ % 2) * 100, rateDate: new Date().toISOString(), automatic: false, sure: true })
    await gold()
    const upload = new FormData()
    upload.append('file', new Blob([new Uint8Array(await sharp({ create: { width: 1200, height: 1500, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer())], { type: 'image/jpeg' }), 'verify-buying.jpg')
    upload.append('_payload', JSON.stringify({ alt: 'A plain ground', provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' }))
    const image = await save('media', upload)

    return {
      base, razorpay, letters: post.mails, post, there: there.url, deepa, ask, read, gold, log, close,
      /** A ready ring of the value at which a PAN is asked for. It can be bought when this has been said. */
      piece: async (name: string) => {
        const own = `${++rings}`.padStart(4, '0'), slug = `verify-ring-${own}`, at = `/shop/${slug}`, form = `/buy/${slug}`
        const id = await save('pieces', { name, slug, sellingMode: 'buy', availability: 'available', huid: `VR${own}`, reference: `VR ${own}`, metal: 'Yellow gold', goldWeight: 4.2, goldPurity: '18kt', diamondValue: 180000, labour: 21110, isRing: true, sizes: '12', ringInside: 16.5, liesAt: kochi, images: [{ image, role: 'hero' }], _status: 'published' })
        if (!(await until(async () => (await read(at)).includes(`"${form}"`), 20_000, 500))) throw new Error(`A piece that lacks nothing cannot be bought on its page: ${plain(await read(at)).slice(0, 300)}`)
        return { id, name, at, form }
      },
      /** Somebody with a number, an address and a connection of his own: the site counts what comes from each of them. */
      somebody: (more: Record<string, string> = {}) => {
        const own = ++people, email = `buyer${own}@test.invalid`
        return { email, line: `10.88.${1 + Math.floor(own / 250)}.${1 + (own % 250)}`, typed: { name: 'Asha Verify', email, phone: `98000 ${10_000 + own}`, delivery: 'courier', who: 'self', addressLine: '12 Walk Road', locality: 'Walk Side', pin: '682001', town: 'Kochi', state: '32', pan: 'ABCPE1234F', bornDay: '1', bornMonth: '2', bornYear: '1980', agree: 'on', ...more } as Record<string, string> }
      },
      orders: (piece: number) => ask<Order>('SELECT id, token, state, holds_piece, link_id, payment_id, amount, number FROM orders WHERE piece_id = $1 ORDER BY id', piece),
      /** What Razorpay writes to the site, as far as it has something to say. */
      hear: (plan: Parameters<typeof razorpay.deliver>[1]) => razorpay.deliver((m) => fetch(base + '/api/razorpay/webhook', { method: 'POST', body: m.body, headers: m.headers }), plan),
      /** What Razorpay knows, for whoever has the key. */
      known: async (path: string) => (await razorpay.fetch(`https://api.razorpay.com/v1/${path}`, { headers: { authorization: `Basic ${btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`)}` } })).json(),
      /** One step on a piece, as the button in the admin sends it: the code of what the site says to it. */
      now: async (piece: number, step: string) => {
        const form = new FormData(); form.append('do', step)
        const { to, says } = (await (await fetch(`${base}/api/pieces/${piece}/now`, { method: 'POST', headers: { ...auth, accept: 'application/json' }, body: form })).json()) as { to?: string; says?: string }
        return new URLSearchParams(to?.split('?')[1]).get('said') ?? says ?? 'nothing'
      },
      /** These mails about this, each of them once, have come to this address. A mail leaves after the answer, so they are waited for, and then a little longer: one too many is a fault as well. */
      got: async (to: string, about: string, wants: RegExp[], say: Say) => {
        const came = () => post.mails.filter((m) => m.to === to && m.subject.includes(about)).map((m) => m.subject)
        if (await until(async () => came().length >= wants.length, 30_000, 250)) await sleep(1500)
        const all = came()
        if (!eachOnce(all, wants)) say(`${to === HOUSE ? 'The house' : 'The buyer'} has got ${all.length} mails and not these ${wants.length}: ${all.join(' | ') || 'none'}`)
        else if (eachOnce([...all, all[0]], wants) || eachOnce(all.slice(1), wants)) say('This check does not notice a mail that comes twice, or not at all')
      },
    }
  } catch (e) { await close(); throw e }
}
type World = Awaited<ReturnType<typeof aShop>>
type Somebody = ReturnType<World['somebody']>

// ---- On a phone ----
/** Types it into the form of a piece, box by box, in the order in which they stand there. */
async function fill(page: Page, typed: Record<string, string>) {
  for (const [name, value] of Object.entries(typed)) {
    const box = page.locator(`.order-form [name="${name}"]`), kind = await box.first().getAttribute('type')
    if (kind === 'radio') await page.locator(`.order-form [name="${name}"][value="${value}"]`).check()
    else if (kind === 'checkbox') await box.check()
    else if (name === 'state') await box.selectOption(value)
    else await box.fill(value)
  }
}
const words = async (page: Page, where: string) => oneLine(await page.locator(where).first().innerText({ timeout: 2000 }).catch(() => ''))
/** Waits until this is said there, and gives back all of it. The page of an order may come anew at any moment, so it is asked again and again. */
const reads = (page: Page, where: string, says: RegExp) => until(async () => { const now = await words(page, where); return says.test(now) && now }, 20_000, 200)
async function mustRead(page: Page, where: string, says: RegExp, when: string) {
  const all = await reads(page, where, says)
  if (!all) throw new Error(`${when} the page says “${(await words(page, where)).slice(0, 400)}” at ${new URL(page.url()).pathname.replace(/[0-9a-f]{40}/, '…')}`)
  return all
}
/** A step on a screen of staff: a tap opens it, a second one does it, and the screen comes anew. */
async function press(page: Page, button: string, fillIn: (form: Locator) => Promise<unknown> = async () => {}) {
  const step = page.locator('.ko-step', { has: page.locator('form button', { hasText: new RegExp(`^${button}$`) }) }).first(), shut = step.locator('xpath=ancestor-or-self::details[not(@open)]')
  while (await shut.count()) await shut.first().locator('> summary').tap()
  await fillIn(step.locator('form'))
  await Promise.all([page.waitForEvent('load', { timeout: 20_000 }), step.getByRole('button', { name: button, exact: true }).tap()])
}
const phoneOf = async (browser: Browser, line: string, more: object = {}) => (await browser.newContext({ ...PHONE, extraHTTPHeaders: { 'x-real-ip': line }, ...more })).newPage()
const pay = (page: Page) => page.getByRole('link', { name: /^Pay ₹/ }).first()

/**
 * The whole way of a piece, by finger (27.3, 2): from its page through the form, a new gold rate, an attempt that fails and
 * one that succeeds, to staff, to the buyer's door, back to the house, the money back to the buyer, and on sale again.
 */
async function walk(w: World, { signIn, staffWalk }: Staff, browser: Browser, engine: string, fail: Say) {
  const { base, razorpay } = w, say = (m: string) => fail(`${engine}: ${m}`), piece = await w.piece(`Walk ring ${engine}`), me = w.somebody(), page = await phoneOf(browser, me.line), shot = (name: string) => page.screenshot({ path: `${SHOTS}/buying-${name}-${engine.toLowerCase()}.png`, fullPage: true })

  // The form, first with nearly everything missing. Then gold costs something else while it is being filled in.
  await page.goto(base + piece.at); await page.getByRole('link', { name: 'Buy this piece' }).first().tap(); await page.waitForURL(base + piece.form)
  await page.locator('.order-form').waitFor(); await page.waitForTimeout(A_PERSON)
  const go = page.getByRole('button', { name: 'Continue' })
  await fill(page, { name: me.typed.name, delivery: 'courier', state: '32' }); await go.tap()
  await mustRead(page, '#now', /Please look at these \d+ fields again/, 'After a form with little in it')
  if ((await page.inputValue('[name=name]')) !== me.typed.name || (await page.inputValue('[name=state]')) !== '32') say('After an error the name or the State is gone')
  await fill(page, me.typed)
  const was = (await words(page, '.price')).match(/₹[\d,]+/)?.[0]
  await w.gold(); await go.tap()
  const [, from, to] = (await mustRead(page, '#now', /was ₹[\d,]+ and is now ₹[\d,]+\./, 'When gold costs something else')).match(/was (₹[\d,]+) and is now (₹[\d,]+)\./)!
  if (from !== was || to === from) say(`The price on the page was ${was}, and the form says that it was ${from} and is now ${to}`)
  if ((await w.orders(piece.id)).length) say('An order was made at a price that nobody has agreed to')
  await shot('new-price'); await go.tap(); await page.waitForURL(/\/order\/[0-9a-f]{40}/, { timeout: 30_000 })

  // The order. For everybody else the piece is held.
  await mustRead(page, 'h1', /^Check and pay$/, 'After the form')
  const [o] = await w.orders(piece.id), mine = `${base}/order/${o.token}`, sum = rupees(o.amount)
  if (sum !== to || (await words(page, 'main a.btn.primary')) !== `Pay ${sum}`) say(`The buyer has agreed to ${to}. The order says ${sum}, and its button “${await words(page, 'main a.btn.primary')}”`)
  if (!(await until(async () => plain(await w.read(piece.at)).includes('held for a buyer'), 15_000, 500))) say('The page of the piece does not say that it is held')
  await shot('waiting')

  // At Razorpay: the first attempt fails, and he goes back as he came. The page of his order finds out by itself. Then it succeeds.
  await pay(page).tap(); await page.waitForURL(`${w.there}/l/**`); await page.fill('[name=contact]', me.typed.phone); await page.getByRole('button', { name: 'Let it fail' }).tap(); await page.getByText('The payment has failed.').waitFor()
  for (let n = 0; n < 3 && !page.url().startsWith(base); n++) await page.goBack()
  await mustRead(page, '#now', /This attempt did not go through\./, 'After an attempt that failed')
  // A mail server takes its time. Whoever comes back from paying opens his page while his receipt is still on its way.
  w.post.slow = 2000
  await shot('failed'); await pay(page).tap(); await page.waitForURL(`${w.there}/l/**`); await page.getByRole('button', { name: 'Pay', exact: true }).tap(); await page.waitForURL(mine, { timeout: 30_000 })
  await mustRead(page, 'h1', /^Paid\.$/, 'After the payment')
  const told = await words(page, 'main')
  await shot('paid'); w.post.slow = 0
  if (!told.includes(`We have received ${sum} for this piece. It is yours.`)) say('The page of a paid order does not say what we have received')
  if (/has not gone out/.test(told)) say('Whoever has just paid reads that his mail has not gone out, while it is being sent')
  // The check is checked: the page does say so when nobody has got the mail.
  const gone = (at: Date | null) => w.ask(`UPDATE order_events SET done_at = $2 WHERE order_id = $1 AND kind = 'mail' AND what = 'paid' AND due_at IS NULL RETURNING id`, o.id, at)
  await until(async () => (await gone(null)).length, 20_000, 250); await page.goto(mine)
  if (!(await reads(page, 'main', /has not gone out/))) say('This check does not notice that a page says nothing about a mail nobody has got')
  await gone(new Date())
  // Every message comes twice, and long after the buyer. Nothing happens a second time.
  const answers = (await w.hear('doubled')).map((r) => r.status)
  if (answers.length < 6 || answers.some((s) => s !== 200)) say(`Razorpay’s messages are answered with ${answers.join(', ')}`)
  const [paid] = await w.orders(piece.id)
  if (paid.state !== 'paid' || !/^TEST\d{4}-\d{4}$/.test(paid.number)) say(`The order stands at “${paid.state}” and has the number ${paid.number}`)
  await w.got(me.email, '', [/please pay by/, /we have received your payment/], say)
  if (!(await until(async () => plain(await w.read(piece.at)).includes('Ask for one like it'), 15_000, 500))) say('The page of a piece that is paid does not say that it is sold')
  // The receipt is whole, and its parts add up.
  const receipt = w.letters.find((m) => m.to === me.email && /received your payment/.test(m.subject))?.text ?? '', wrong = (text: string) => receiptFaults(text, paid, 'Kerala', ['CGST', 'SGST'])
  if (wrong(receipt).length) say(`The receipt: ${wrong(receipt).join('; ')}`)
  else if (!wrong(receipt.replace(/(SGST[^:\n]*: ₹)/, '$11')).length || !wrong(receipt.replace(/^Reverse charge.*$/m, '')).length) say('This check does not notice a receipt that lacks a line, or does not add up')
  if (/ABCPE1234F/.test(w.letters.map((m) => m.subject + m.text).join())) say('A PAN stands in a mail')

  // Staff, the next day: nothing leaves the house on the day of the payment.
  await w.ask(`UPDATE orders SET paid_at = paid_at - interval '1 day', known_at = known_at - interval '1 day' WHERE id = $1`, o.id)
  const desk = await phoneOf(browser, '10.88.0.2'), order = `${base}/admin/collections/orders/${o.id}`
  await signIn(desk, base, w.deepa); await staffWalk(desk, base, o.id, say, engine === 'Chromium' ? SHOTS : undefined)

  // It has arrived, and he wants to give it back.
  await page.goto(mine); await mustRead(page, 'h1', /^Delivered\.$/, 'After the delivery'); await shot('delivered')
  await page.locator('summary', { hasText: 'I want to return this piece' }).tap(); await page.locator('[name=why][value=mind]').check(); await page.getByRole('button', { name: 'Send', exact: true }).tap(); await page.waitForURL(/said=return-wanted/)
  await mustRead(page, '#now', /Thank you\. We have noted it/, 'After the wish to return it')
  await desk.goto(order); await press(desk, 'Take the piece back', async (form) => { await form.locator('[name=why][value=mind]').check(); await form.locator('[name=here]').check() })
  await mustRead(desk, '.ko-state', /^Taken back$/, 'After the piece was taken back')
  if (!(await words(desk, '.ko-money')).includes(`refund ${sum} in full`)) say(`Staff do not read how the money goes back: “${await words(desk, '.ko-money')}”`)
  await desk.screenshot({ path: `${SHOTS}/admin-order-back-${engine.toLowerCase()}.png`, fullPage: true })

  // The refund is made at Razorpay. The page sees it by itself, and only then is the piece for sale again, when somebody says so.
  razorpay.refund(paid.payment_id, Number(o.amount), 'processed'); await w.hear('normal')
  await until(async () => { await page.goto(mine); return (await words(page, '#now')).includes(`Razorpay has sent ${sum}`) }, 15_000, 500); await mustRead(page, '#now', /Razorpay has sent ₹/, 'After the refund'); await shot('refunded')
  if ((await w.read(piece.at)).includes(`"${piece.form}"`)) say('A piece that was taken back can be bought before anybody has said that it is back on sale')
  await desk.goto(order); await press(desk, 'Back on sale')
  if (!(await until(async () => (await w.read(piece.at)).includes(`"${piece.form}"`), 15_000, 500))) say('A piece that is back on sale cannot be bought on its page')
  await w.got(me.email, '', [/please pay by/, /we have received your payment/, /who looks after it/, /is on its way$/, /: delivered$/, /noted your message/, /taken the piece back/, /is on its way back to you/], say)
  await w.got(HOUSE, paid.number, [/Paid: /, /Please look today: /, /Money to go back: /], say)
  if ((await page.context().cookies()).length) say(`The buyer has got a cookie: ${(await page.context().cookies()).map((c) => c.name).join(', ')}`)
  await Promise.all([page.context().close(), desk.context().close()])
  return { me, order: o }
}

/** The whole way without script (27.3, 3): a bank that answers late, of which no message comes, “Look again”, and an order that the buyer cancels himself. */
async function bare(w: World, browser: Browser, engine: string, fail: Say) {
  const { base, razorpay } = w, say = (m: string) => fail(`${engine}: ${m}`), piece = await w.piece(`Bare ring ${engine}`), me = w.somebody({ pin: '600001', town: 'Chennai', state: '33' }), page = await phoneOf(browser, me.line, { javaScriptEnabled: false })
  const button = async (name: string | RegExp) => { await Promise.all([page.waitForNavigation({ timeout: 30_000 }), page.getByRole('button', { name }).first().tap()]) }
  await page.goto(base + piece.at); await Promise.all([page.waitForURL(base + piece.form), page.getByRole('link', { name: 'Buy this piece' }).first().tap()]); await page.waitForTimeout(A_PERSON)
  await fill(page, { ...me.typed, pin: '12' }); await button('Continue')
  await mustRead(page, '#now', /Please look at this field again/, 'After a form with a wrong PIN code')
  if ((await page.inputValue('[name=state]')) !== '33' || (await page.inputValue('[name=addressLine]')) !== me.typed.addressLine) say('After an error the State or the street is gone')
  await fill(page, { pin: '600001', pan: me.typed.pan, bornDay: '1', bornMonth: '2', bornYear: '1980', agree: 'on' }); await button('Continue')
  await mustRead(page, 'h1', /^Check and pay$/, 'After the form')
  const [o] = await w.orders(piece.id), mine = `${base}/order/${o.token}`, sum = rupees(o.amount)
  if ((await pay(page).count()) !== 1) say('An order that waits for its payment has no button to pay')

  await Promise.all([page.waitForURL(`${w.there}/l/**`), pay(page).tap()]); await button('The bank does not answer'); await page.getByText('The bank has not answered yet.').waitFor()
  await page.goto(mine); await button('Look again')
  await mustRead(page, '#now', /We have not yet heard from your bank\. Please do not pay a second time\./, 'While the bank says nothing')
  if (await pay(page).count()) say('While the bank says nothing the page offers to pay a second time')
  const link = (await w.known(`payment_links/${o.link_id}`)) as { order_id: string }, { items: [first] } = (await w.known(`orders/${link.order_id}/payments`)) as { items: { id: string }[] }
  razorpay.pay(o.link_id, 'captured', first.id); await w.hear('missing'); await page.waitForTimeout(ASKED_AGAIN); await button('Look again')
  await mustRead(page, 'h1', /^Paid\.$/, 'After the bank has answered')
  const receipt = await until(async () => w.letters.find((m) => m.to === me.email && /received your payment/.test(m.subject))?.text, 20_000, 250), wrong = receiptFaults(receipt ?? '', (await w.orders(piece.id))[0], 'Tamil Nadu', ['IGST'])
  if (wrong.length || /CGST|SGST/.test(receipt ?? '')) say(`The receipt of a buyer in another State: ${wrong.join('; ') || 'it names the taxes of Kerala'}`)

  await page.locator('summary', { hasText: 'Cancel this order' }).tap(); await button(/^Yes, cancel and refund/)
  await mustRead(page, 'h1', /^This order is cancelled\.$/, 'After the buyer has cancelled')
  const [ended] = await w.orders(piece.id)
  if (ended.state !== 'cancelled') say(`The buyer has cancelled, and the order stands at “${ended.state}”`)
  razorpay.refund(ended.payment_id, Number(o.amount), 'processed'); await w.hear('normal')
  await until(async () => { await page.goto(mine); return (await words(page, '#now')).includes('Razorpay has sent') }, 15_000, 500); await mustRead(page, '#now', new RegExp(`Razorpay has sent ${sum}`), 'After the refund')
  // The piece was paid for, so somebody may have taken it out already: it waits until staff say that it can be sold.
  if ((await w.read(piece.at)).includes(`"${piece.form}"`)) say('The piece of a cancelled order can be bought before anybody has said that it is back on sale')
  const free = await w.now(piece.id, 'back-on-sale')
  if (free !== 'back-on-sale' || !(await until(async () => (await w.read(piece.at)).includes(`"${piece.form}"`), 15_000, 500))) say(`After an order was cancelled the piece cannot be put back on sale: “${free}”`)
  await w.got(me.email, '', [/please pay by/, /we have received your payment/, /is cancelled$/, /is on its way back to you/], say)
  await page.context().close()
  return { me, order: o }
}

// ---- As a browser without script sends it ----
/** The form of a piece with every hidden field as it came, filled in by this buyer. */
async function paper(w: World, form: string, who: Somebody) {
  const html = await w.read(form, who.line), own = /<form[^>]*class="order-form"[\s\S]*?<\/form>/.exec(html)?.[0], data = new FormData()
  if (!own) throw new Error(`There is no form at ${form}: ${plain(html).slice(0, 300)}`)
  for (const [, at] of own.matchAll(/<input type="hidden"([^>]*)>/g)) data.append(typedAs(/ name="([^"]*)"/.exec(at)?.[1] ?? ''), typedAs(/ value="([^"]*)"/.exec(at)?.[1] ?? ''))
  for (const [name, value] of Object.entries(who.typed)) data.append(name, value)
  return { who, data }
}
type Paper = Awaited<ReturnType<typeof paper>>
/** The address of the order that comes of it, or what the page says instead. */
async function send(w: World, form: string, { who, data }: Paper) {
  const r = await fetch(w.base + form, { method: 'POST', body: data, redirect: 'manual', headers: { origin: w.base, 'x-real-ip': who.line } }), token = r.headers.get('location')?.match(/^(?:https?:\/\/[^/]+)?\/order\/([0-9a-f]{40})\b/)?.[1]
  return token ? { token, says: '' } : { token: null, says: `${r.status} ${plain(await r.text())}` }
}
const end = async (w: World, token: string) => (await fetch(`${w.base}/order/${token}/step`, { method: 'POST', body: new URLSearchParams({ do: 'cancel' }), redirect: 'manual' })).headers.get('location') ?? ''

/** Two buyers in the same second, and a boutique against the website (27.3, 5 and 6). Nobody is asked to be polite: whoever comes second has to hear it from the site. */
async function race(w: World, { fail, note, stopped }: { fail: Say; note: Say; stopped: () => boolean }) {
  const piece = await w.piece('Race ring'), many = async (n: number) => { const all: Paper[] = []; while (all.length < n) all.push(...(await Promise.all(Array.from({ length: Math.min(10, n - all.length) }, () => paper(w, piece.form, w.somebody()))))); return all }
  const locks = async () => (await w.orders(piece.id)).filter((o) => o.holds_piece).length
  /** Both forms at the same moment. Exactly one of them leads to an order, and the other one says why it does not. The order is ended again. */
  const round = async (two: Paper[], name: string, say: Say) => {
    const both = await Promise.all(two.map((p) => send(w, piece.form, p))), won = both.flatMap((a) => (a.token ? [a.token] : [])), lost = both.filter((a) => !a.token)
    if (won.length !== 1) say(`${name}: ${won.length} of two buyers have the piece. ${lost.map((a) => a.says.slice(0, 300)).join(' | ')}`)
    for (const { says } of lost) if (!/Someone else is buying this piece at the moment\. It may become free again/.test(says)) say(`${name}: whoever came second reads “${says.slice(0, 300)}”`)
    if ((await locks()) !== won.length) say(`${name}: ${won.length} orders, and ${await locks()} of them have the piece`)
    for (const token of won) { const to = await end(w, token); if (!to.includes(`/order/${token}?said=cancel`)) say(`${name}: the order cannot be ended: ${to.replace(token, '…')}`) }
  }
  const [buyers, more] = [await many(100), await many(30)]
  await sleep(A_PERSON)
  for (let n = 0; n < 50 && !stopped(); n++) await round(buyers.splice(0, 2), `Round ${n + 1}`, fail)

  let boutique = 0
  for (let n = 0; n < 10 && !stopped(); n++) {
    // Each of the two is to win some of them: at first the boutique begins earlier, at the end the buyer.
    const ahead = (5 - n) * 80, [web, desk] = await Promise.all([sleep(Math.max(0, ahead)).then(() => send(w, piece.form, more.pop()!)), sleep(Math.max(0, -ahead)).then(() => w.now(piece.id, 'sold'))]), sold = desk === 'sold'
    if (Boolean(web.token) === sold) fail(`Against the boutique, round ${n + 1}: ${sold ? 'both have the piece' : 'neither has it'}. Staff read “${desk}”, the buyer “${web.says.slice(0, 300)}”`)
    if (sold && !web.token && !/has been sold|held at the moment/.test(web.says)) fail(`Against the boutique, round ${n + 1}: the buyer reads “${web.says.slice(0, 300)}”`)
    if (!sold && desk !== 'buyer-paying') fail(`Against the boutique, round ${n + 1}: staff read “${desk}”`)
    if (web.token) await end(w, web.token)
    if (sold) { boutique++; const free = await w.now(piece.id, 'back-on-sale'); if (free !== 'back-on-sale') fail(`A sale in the boutique cannot be undone: “${free}”`) }
  }
  if (!stopped() && boutique % 10 === 0) fail(`Against the boutique the same one was first ten times, so nobody knows what the other way round would have been: the boutique ${boutique} times`)
  const rows = await w.orders(piece.id)
  if (rows.some((o) => o.holds_piece)) fail('At the end somebody still has the piece')
  if (rows.length !== 60) fail(`Sixty times somebody was first, and ${rows.length} orders are kept: whoever comes second leaves nothing behind`)
  note(`Fifty rounds of two buyers, and ten of a buyer against the boutique, which was first ${boutique} times.`)

  // The check is checked: without the rule of the database two orders have one piece, and this has to be noticed.
  const [{ indexdef }] = await w.ask<{ indexdef: string }>(`SELECT indexdef FROM pg_indexes WHERE indexname = 'orders_holds_piece_idx'`), said: string[] = []
  await w.ask('DROP INDEX orders_holds_piece_idx')
  let tried = 0
  while (!said.length && more.length > 1 && !stopped()) { tried++; await round(more.splice(0, 2), 'Without the rule', (m) => said.push(m)) }
  if (!said.some((m) => /2 of two buyers have the piece/.test(m))) fail(`This check does not notice that the database lets two orders have one piece: ${said.join(' | ') || `${tried} rounds went well without the rule`}`)
  else { await w.ask(indexdef); note(`With that rule taken out of the database two buyers had the piece in round ${tried}, and it was noticed.`) }
}

/** The addresses that are not for everybody, and a database that is gone while somebody comes back from paying (27.3, 8). */
async function doors(w: World, run: Run, fail: Say, note: Say) {
  const { base, razorpay } = w, piece = await w.piece('Door ring'), mine = await paper(w, piece.form, w.somebody())
  await sleep(A_PERSON)
  const { token, says } = await send(w, piece.form, mine)
  if (!token) throw new Error(`Nobody can order: ${says.slice(0, 300)}`)
  const get = (path: string) => fetch(base + path, { redirect: 'manual' }), [o] = await w.orders(piece.id), other = token.slice(0, -1) + (token.endsWith('0') ? '1' : '0'), state = async () => (await w.orders(piece.id))[0].state
  /** What is the buyer's alone. */
  const look = async (get: (path: string) => Promise<Response>, say: Say) => {
    for (const [path, status] of [[`/order/${token}`, 200], [`/order/${other}`, 404], [piece.form, 200]] as const) {
      const r = await get(path), text = await r.text(), name = path.replace(token, 'the right address').replace(other, 'an address with one sign changed')
      if (r.status !== status) say(`${name} answers ${r.status}`)
      if (!/no-store/.test(r.headers.get('cache-control') ?? '')) say(`${name} may be kept on the way: ${r.headers.get('cache-control')}`)
      if (!/noindex/.test(r.headers.get('x-robots-tag') ?? '')) say(`${name} may be listed by search engines`)
      if (status === 404 && /Door ring|Asha|Walk Road/.test(text)) say('An address with one sign changed tells something of the order')
    }
    if (/\/(?:order|buy)\b/.test(await (await get('/sitemap.xml')).text())) say('An order or the form of a piece stands in the sitemap')
  }
  await look(get, fail)
  // The check is checked: each of these faults has to be noticed.
  const without = (header: string) => async (path: string) => { const r = await get(path), headers = new Headers(r.headers); headers.delete(header); return new Response(await r.text(), { status: r.status, headers }) }
  for (const [what, spoilt] of Object.entries({
    'a page that may be kept on the way': without('cache-control'), 'a page that search engines may list': without('x-robots-tag'),
    'an address with one sign changed that opens the order': (path: string) => get(path.replace(other, token)), 'an order in the sitemap': async (path: string) => (path === '/sitemap.xml' ? new Response(`<loc>${base}/order/${token}</loc>`) : get(path)),
  })) { const said: string[] = []; await look(spoilt, (m) => said.push(m)); if (!said.length) fail(`This check does not notice ${what}`) }
  if (!(await end(w, other)).endsWith('/order/unknown') || (await state()) !== 'awaiting') fail('A button of an order can be pressed with an address that has one sign changed')

  // He has paid. Somebody else writes to the site as if he were Razorpay, and then the database is gone.
  razorpay.pay(o.link_id, 'captured')
  const back = new URL(razorpay.returnAddress(o.link_id)), way = back.pathname + back.search, forged = (await w.hear('forged')).map((r) => r.status)
  if (!forged.length || forged.some((s) => s !== 400) || (await state()) !== 'awaiting') fail(`Messages that Razorpay has not signed are answered with ${forged.join(', ')}, and the order stands at “${await state()}”`)
  const astray = await get(way.replace(/.$/, (c) => (c === '0' ? '1' : '0')))
  if (!astray.headers.get('location')?.endsWith('/order/unknown')) fail(`A way back that Razorpay has not signed leads to ${astray.headers.get('location')?.replace(token, 'the order')}`)
  await run.sql(`ALTER DATABASE ${run.database} WITH ALLOW_CONNECTIONS false`)
  try {
    await run.sql(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${run.database}'`)
    const r = await get(way), said = plain(await r.text()), refused = (await w.hear('normal')).map((m) => m.status)
    if (r.status !== 503 || !/We cannot open your order just now/.test(said) || !/Please do not pay a second time/.test(said)) fail(`Whoever comes back from paying while the database is gone gets ${r.status}: ${said.slice(0, 300)}`)
    if (!refused.length || refused.some((s) => s !== 500)) fail(`While the database is gone Razorpay’s messages are answered with ${refused.join(', ')}. It sends again only what is not taken`)
  } finally { await run.sql(`ALTER DATABASE ${run.database} WITH ALLOW_CONNECTIONS true`) }
  // What was refused comes again. The payment was made while the site knew nothing, and is not lost.
  if (!(await until(async () => { const again = await w.hear('normal'); return again.length > 0 && again.every((r) => r.ok) }, 30_000, 1000))) fail('After the database is back Razorpay’s messages are still refused')
  if (!(await until(async () => (await state()) === 'paid', 20_000, 500))) fail(`After the database is back the order stands at “${await state()}”, although it is paid`)
  const home = await get(way)
  if (home.status !== 303 || !home.headers.get('location')?.endsWith(`/order/${token}`)) fail(`After the database is back the way back answers ${home.status}`)
  const timer = await fetch(base + '/orders/tidy', { headers: { authorization: `Bearer ${run.env.CRON_SECRET}` } }), done = (await timer.json().catch(() => ({}))) as { left?: string[] }
  if (!timer.ok || done.left?.length !== 0) fail(`The timer of online buying answers ${timer.status} and has left undone: ${done.left?.join(', ')}`)
  note('An address with one sign changed, a stranger’s message, the way back and Razorpay’s messages while the database was gone: the payment was found afterwards. The timer went through.')
}

/** Online buying as it happens (27.3, 2, 3, 5, 6 and 8), against the stand-ins for Razorpay and the mail server. What its pages say in every state is looked at in buying.ts. It changes the settings of the site, so it comes last. */
export async function shopChecks(base: string, admin: Who, run: Run) {
  const kept: { shop?: Promise<World> } = {}, shop = () => (kept.shop ??= aShop(base, admin, run))
  /** Once in each engine there is. Safari's stands on every iPhone. */
  const inEach = async (c: { fail: Say; note: Say }, go: (browser: Browser, engine: string) => Promise<{ me: Somebody; order: Order }>) => {
    mkdirSync(SHOTS, { recursive: true })
    const w = await shop(), [{ last }] = await w.ask<{ last: number }>('SELECT coalesce(max(id), 0) AS last FROM problems'), been = [await go(await openChromium(), 'Chromium')]
    if (hasWebKit()) been.push(await go(withKey(closeWithCheck(await webkit.launch())), 'WebKit'))
    else (process.env.CI ? c.fail : c.note)('Safari’s engine is not installed on this machine, so nobody went this way in it.')
    // On the whole way no page has failed, and what a buyer has typed stands nowhere where others read.
    const faults = await w.ask('SELECT * FROM problems WHERE id > $1', last), said = w.log() + JSON.stringify(faults)
    for (const f of faults) c.fail(`On the way something failed: ${JSON.stringify(f).slice(0, 400)}`)
    for (const { me, order } of been) for (const what of traces(said, me, order)) c.fail(`The log of the server or a note about a fault holds ${what} of a buyer`)
    if (traces(`${said} GET /order/${been[0].order.token} ${been[0].me.typed.phone.replace(' ', '')}`, been[0].me, been[0].order).length < 2) c.fail('This check does not notice a buyer’s number or the address of his order in the log')
  }

  await check('shop-walk', 'Online buying by finger, the whole way: a new gold rate, a failed attempt, paid, sent, given back, refunded, and on sale again', async (c) => {
    if (notYet()) return c.wait(NOT_YET)
    const staff = (await import('./admin')) as unknown as Staff
    await inEach(c, async (browser, engine) => walk(await shop(), staff, browser, engine, c.fail))
    c.note('One piece in each engine, from its page to the buyer’s door and back. Every mail came once, although every message of Razorpay came twice.')
  })
  await check('shop-bare', 'Online buying without script, the whole way: a wrong field, a bank that answers late, “Look again”, and an order that the buyer cancels', async (c) => {
    if (notYet()) return c.wait(NOT_YET)
    await inEach(c, async (browser, engine) => bare(await shop(), browser, engine, c.fail))
    c.note('No message of Razorpay came: the payment was found because the buyer looked again.')
  })
  await check('shop-doors', 'Online buying: an order opens at its whole address alone, and no payment is lost when the database is gone for a moment', async ({ fail, note, wait }) => { if (notYet()) return wait(NOT_YET); await doors(await shop(), run, fail, note) })
  await check('shop-race', 'Two buyers in the same second, fifty times, and the boutique against the website, ten times: one piece is sold once', async (c) => { if (notYet()) return c.wait(NOT_YET); await race(await shop(), c) })
  await kept.shop?.then((w) => w.close(), () => {})
}
