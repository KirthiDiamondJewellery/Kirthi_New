import type { Page } from '@playwright/test'
import pg from 'pg'
import { codeAt, halfMinute } from '../../src/lib/oneTimeCode'
import { keyOf, wrongCode } from '../../tests/phone'
import { check, openChromium, runBeside, sleep, tail, type Say } from './lib'
import { barriers } from './look'
import { reading, tooSmall } from './reading'
import { doors } from './site'

type Admin = { email: string; password: string }
type Told = Pick<Say, 'fail' | 'note'>
const ASKED_BY = 'Somebody the checks have made up'
const PHONE = 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36'

/** Somebody with a browser of their own, as far as the site can tell. */
function visitor(base: string) {
  const jar = new Map<string, string>()
  const ask = async (path: string, body?: object) => {
    const r = await fetch(base + path, { method: body ? 'POST' : 'GET', redirect: 'manual', headers: { 'content-type': 'application/json', 'user-agent': PHONE, 'sec-fetch-site': 'same-origin', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }, body: body && JSON.stringify(body) })
    const set = r.headers.getSetCookie()
    for (const c of set) { const [, name, value] = c.match(/^([^=]+)=([^;]*)/)!, ends = c.match(/expires=([^;]+)/i)?.[1]; if (ends && Date.parse(ends) <= Date.now()) jar.delete(name); else jar.set(name, value) }
    return { status: r.status, text: await r.text(), set, keep: r.headers.get('cache-control') ?? '' }
  }
  return { jar, ask }
}
/** The app on the phone. A code counts once, so each time it waits for one that has not been used, and that does not run out on the way. */
function app(letters: string) {
  const key = keyOf(letters)
  let last = 0
  return { key, used: () => codeAt(key, last), next: async () => { last = Math.max(last + 1, halfMinute(Date.now() - 20_000)); while (last > halfMinute() + 1) await sleep(500); return codeAt(key, last) } }
}
/** The admin is drawn in the browser. What the site sends is the data for it, and there the key stands in the link that opens the app. */
export const lettersIn = (page: string) => page.match(/otpauth:\/\/[^"\\]*?secret=([A-Z2-7]{32})/)?.[1]
/** Words that stand only on the page for the code, and how the first screen of the admin is known. */
const ASKS = 'An owner can take the second step off your account', FIRST_SCREEN = 'kd-card'
const user = (text: string) => { try { return (JSON.parse(text) as { user?: { id: number } | null }).user ?? null } catch { return null } }
const onDatabase = async (env: Record<string, string>, ...questions: string[]) => { const c = new pg.Client({ connectionString: env.DATABASE_URL }); await c.connect(); try { const rows: { [column: string]: unknown }[][] = []; for (const q of questions) rows.push((await c.query(q)).rows); return rows } finally { await c.end() } }

/** Everything that is asked of the site from outside. The test of the checks asks a copy with faults the same. */
async function fromOutside(base: string, admin: Admin, { fail, note }: Told, { env, log }: { env: Record<string, string>; log?: () => string }) {
  const HALF = { status: 202, keys: 'payload-second-step' }
  const owner = visitor(base), first = await owner.ask('/api/users/login', admin)
  if (first.status !== 200 || !user(first.text) || owner.jar.has(HALF.keys)) fail(`While nobody is asked for a second step, a sign-in is answered with ${first.status}, and leaves ${[...owner.jar.keys()].join(', ') || 'nothing'}`)
  const ask = (who: 'nobody' | 'everybody', by = owner) => by.ask('/api/globals/site-settings', { secondStep: who })
  const on = await ask('everybody')
  if (on.status !== 200) throw new Error(`The second step cannot be switched on: ${on.status} ${on.text.slice(0, 300)}`)
  if (!user((await owner.ask('/api/users/me')).text)) fail('Whoever is signed in when the second step is switched on is thrown out')

  // Whoever opens a request leaves one line in the record of changes, however often. Whoever reads the list leaves one about the list.
  const [[{ id: request }]] = await onDatabase(env, `INSERT INTO enquiries (name, phone) VALUES ('${ASKED_BY}', '+91 90000 00009') RETURNING id`)
  const linesOf = async (where: string) => (JSON.parse((await owner.ask(`/api/audit-log?where[area][equals]=enquiries&${where}`)).text) as { docs: { action: string; userEmail: string; about: string }[] }).docs
  const opened = async () => (await linesOf(`where[document][equals]=${request}`)).filter((l) => l.action === 'opened')
  if (!(await owner.ask('/api/enquiries?limit=100')).text.includes(ASKED_BY)) throw new Error('The list of requests does not show the one that was put into it')
  await sleep(1000)
  const early = (await opened()).length
  if (!(await linesOf('where[action][equals]=list%20opened')).some((l) => l.userEmail === admin.email)) fail('Whoever reads the list of requests, with its names and numbers, leaves no line in the record')
  for (let i = 0; i < 3; i++) if ((await owner.ask(`/api/enquiries/${request}`)).status !== 200) fail('A request cannot be opened')
  // It is written after the answer has gone, so nobody waits for it.
  for (let i = 0; i < 12 && !(await opened()).length; i++) await sleep(250)
  const noted = await opened()
  if (early) fail('The record says that a request was opened when only the list was looked at')
  if (noted.length !== 1 || noted[0].userEmail !== admin.email || noted[0].about !== ASKED_BY) fail(`A request that one person opens three times leaves ${noted.length} lines in the record instead of one that names both`)

  // The password alone. Whoever has it holds a pass that opens one page, and nothing else.
  const fresh = visitor(base), half = await fresh.ask('/api/users/login', admin)
  if (half.status !== HALF.status || /"(token|user|exp)"/.test(half.text) || [...fresh.jar.keys()].join() !== HALF.keys) fail(`The password alone is answered with ${half.status} ${half.text.slice(0, 120)}, and leaves ${[...fresh.jar.keys()].join(', ')}`)
  for (const c of half.set) if (!/httponly/i.test(c) || !/samesite=strict/i.test(c)) fail('A script in the page can read the pass, or another site can use it')
  const { lists, settings } = doors(), asked = [...lists.map((l) => `/api/${l}`), ...settings.map((g) => `/api/globals/${g}`)]
  for (const path of asked) { const { status, text } = await fresh.ask(path); if (![401, 403, 404, 501].includes(status) && text !== '{"message":"Not Found","value":null}') fail(`${path} answers whoever has only the password with ${status}`) }
  if (user((await fresh.ask('/api/users/me')).text)) fail('The site takes whoever has only the password for signed in')
  if (!(await owner.ask('/admin')).text.includes(FIRST_SCREEN)) throw new Error('The first screen of the admin is not known by its cards any more')
  if ((await fresh.ask('/admin')).text.includes(FIRST_SCREEN)) fail('The admin opens to whoever has only the password')

  // Setting it up. The page is for this browser alone, and is not kept by it.
  const page = await fresh.ask('/admin/second-step'), letters = lettersIn(page.text)
  if (!letters) throw new Error('After the password no key for the phone is shown: ' + page.text.replace(/<[^>]+>/g, ' ').slice(0, 200))
  if (!/no-store/.test(page.keep)) fail(`The page that shows the key may be kept: ${page.keep || 'it says nothing about it'}`)
  const stranger = visitor(base), phone = app(letters)
  const seen = (await stranger.ask('/admin/second-step')).text
  if (lettersIn(seen) || seen.includes(ASKS)) fail('A stranger is shown the page for the code')
  const code = await phone.next(), pass = fresh.jar.get(HALF.keys)!
  if ((await stranger.ask('/api/users/second-step/set-up', { code })).status !== 403) fail('A stranger can set up a second step')
  if ((await fresh.ask('/api/users/second-step/set-up', { code: wrongCode(phone.key) })).status !== 401) fail('A second step is set up with a code that proves nothing')
  const done = await fresh.ask('/api/users/second-step/set-up', { code }), spares = (JSON.parse(done.text) as { spares?: string[] }).spares ?? []
  if (done.status !== 200 || spares.length !== 10 || !user((await fresh.ask('/api/users/me')).text)) fail(`The right code sets nothing up: ${done.status} ${done.text.slice(0, 200)}`)

  // From now on a code is asked for, and each counts once.
  const withPassword = async () => { const v = visitor(base); await v.ask('/api/users/login', admin); return v }
  const enter = async (typed: string, v?: Awaited<ReturnType<typeof withPassword>>) => { const who = v ?? (await withPassword()), r = await who.ask('/api/users/second-step', { code: typed }); return { ...r, who } }
  const again = (await (await withPassword()).ask('/admin/second-step')).text
  if (!again.includes(ASKS)) throw new Error('The page for the code is not known by its words any more')
  if (lettersIn(again)) fail('The key is shown a second time')
  if ((await enter(phone.used())).status !== 401) fail('A code that was used counts a second time')
  const both = [await withPassword(), await withPassword()], same = await phone.next(), answers = await Promise.all(both.map((v) => enter(same, v))), inside = answers.find((r) => r.who.jar.has('payload-token'))
  if (answers.filter((r) => r.status === 200).length !== 1) fail(`Of two who send the same code at the same moment ${answers.filter((r) => r.status === 200).length} are let in`)
  if (!inside) throw new Error(`The right code lets nobody in: ${answers.map((r) => `${r.status} ${r.text.slice(0, 200)}`).join(' | ')}`)
  const spare = [await enter(spares[0]), await enter(spares[0])]
  if (spare.map((r) => r.status).join() !== '200,401') fail(`A spare code, used twice, is answered with ${spare.map((r) => r.status).join(' and ')}`)

  // Nobody is told the key again, not even the owner, and it can be read nowhere.
  const { id } = user((await inside.who.ask('/api/users/me')).text)!, told: [string, string][] = []
  for (const path of ['/api/users/me', '/api/users', `/api/users/${id}?depth=2`, '/api/access', '/api/globals/site-settings', '/api/audit-log?limit=100', '/api/second-steps', '/admin/account', '/admin/collections/audit-log']) told.push([path, (await inside.who.ask(path)).text])
  const [held] = await onDatabase(env, 'SELECT * FROM second_steps')
  told.push(['The table of the second steps', JSON.stringify(held)], ['The log of the server', log?.() ?? ''])
  for (const [where, text] of told) for (const [what, words] of [['the key of a phone', letters], ...spares.map((s) => ['a spare code', s]), ...spares.map((s) => ['a spare code', s.replace(' ', '')])]) if (new RegExp(`(?<!\\d)${words}(?!\\d)`).test(text)) fail(`${where} gives away ${what}`)
  const lines = (JSON.parse(told.find(([p]) => p.startsWith('/api/audit-log'))![1]) as { docs: { action: string; about: string }[] }).docs.map((l) => `${l.action}: ${l.about}`)
  for (const want of ['signed in: a phone with Android', 'wrong code refused: a phone with Android', 'second step set up: a phone with Android']) if (!lines.includes(want)) fail(`The record of changes does not say “${want}”`)
  if (told.some(([, text]) => text.includes('Pixel 10'))) fail('The record keeps the whole line that a browser sends about itself')

  // Once nothing is set up any more, whoever has copied the pass of a sign-in that is over could set up a phone of their own with it.
  const onceMore = async (when: string) => { const copied = visitor(base); copied.jar.set(HALF.keys, pass); if (lettersIn((await copied.ask('/admin/second-step')).text)) fail(`${when} a pass that was used opens the set-up once more`) }
  if (log) {
    // The phone is lost, and there is no other owner.
    const made = await runBeside('pnpm', ['-s', 'owner:link', admin.email, 'lost-phone'], env), token = made.out.match(/\/admin\/reset\/([0-9a-f]{40})/)?.[1], anew = visitor(base)
    if (!token) throw new Error('The command for a lost phone makes no link: ' + tail(made.out))
    await onceMore('After “pnpm owner:link … lost-phone”')
    if (user((await owner.ask('/api/users/me')).text)) fail('After “pnpm owner:link … lost-phone” whoever finds the phone is still signed in on it')
    const reset = await anew.ask('/api/users/reset-password', { token, password: admin.password }), other = lettersIn((await anew.ask('/admin/second-step')).text)
    if (reset.status !== HALF.status || [...anew.jar.keys()].join() !== HALF.keys) fail(`A link for a new password goes past the second step: ${reset.status} ${reset.text.slice(0, 200)}`)
    if (!other || other === letters) throw new Error('After “pnpm owner:link … lost-phone” no other phone can be set up')
    if ((await anew.ask('/api/users/second-step/set-up', { code: await app(other).next() })).status !== 200) fail('After “pnpm owner:link … lost-phone” the new phone is not taken')
    if ((await ask('nobody', anew)).status !== 200) fail('The second step cannot be switched off again')
  } else {
    for (const who of ['nobody', 'everybody'] as const) await ask(who, inside.who)
    await onceMore('Switched off and on again,')
    await ask('nobody', inside.who)
  }
  const [left] = await onDatabase(env, 'SELECT account FROM second_steps'), after = await visitor(base).ask('/api/users/login', admin)
  if (left.length) fail('Nobody is asked any more, and what was set up is still kept')
  if (after.status !== 200 || !user(after.text)) fail(`After it was switched off again a sign-in is answered with ${after.status}`)
  note(`Whoever had only the password was refused at ${lists.length} lists, ${settings.length} settings and the admin itself.`)
}

/** The same through the screens, at the width of a phone. */
async function onAPhone(base: string, admin: Admin, { fail, note }: Told, shots: string) {
  const browser = await openChromium(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage()
  // An older browser, or one inside another app, copies nothing.
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { value: undefined }))
  const at = (what: string) => page.waitForFunction((it) => document.activeElement?.matches(it), what, { timeout: 5000 }).then(() => true, () => false)
  const looked = async (what: string, on: Page = page) => {
    await on.waitForLoadState('networkidle')
    const { cut, faded } = await reading(on)
    for (const [how, words] of [['words are cut off', cut], ['words cannot be seen', faded], ['too small for a finger', await tooSmall(on)], ['axe', await barriers(on)]] as const) if (words.length) fail(`${what}: ${how}: ${words.slice(0, 4).join(' | ')}`)
    await on.screenshot({ path: `${shots}/second-step-${what.toLowerCase().replaceAll(' ', '-')}.png`, fullPage: true })
  }
  const signIn = async (to = '') => {
    await page.goto(base + '/admin/login' + to)
    await page.fill('input[name="email"]', admin.email)
    await page.fill('input[name="password"]', admin.password)
    await page.locator('form button[type="submit"]').click()
  }
  await signIn()
  await page.waitForURL((u) => u.pathname === '/admin', { timeout: 20_000 }).catch(() => fail(`While nobody is asked, signing in leads to ${page.url()}`))
  const ask = async (who: string) => { const r = await page.request.post(base + '/api/globals/site-settings', { headers: { 'sec-fetch-site': 'same-origin' }, data: { secondStep: who } }); if (!r.ok()) throw new Error(`The setting cannot be changed to “${who}”: ${r.status()} ${(await r.text()).slice(0, 200)}`) }
  await ask('everybody')
  await ctx.clearCookies()
  await signIn('?redirect=%2Fadmin%2Fcollections%2Fenquiries')
  await page.waitForURL(/\/admin\/second-step/, { timeout: 20_000 })
  await page.locator('.kd-letters').waitFor()
  await looked('Setting it up')
  if (!(await page.getByText('If no owner can get in').count())) fail('Whoever stands at the set-up without a phone finds no word about what to do')
  // The picture says the same as the text beneath it: the app takes either.
  const letters = (await page.locator('.kd-letters').innerText()).replace(/\s/g, ''), phone = app(letters)
  if (!(await page.getByRole('link', { name: 'Open the app' }).getAttribute('href'))?.includes(`secret=${letters}&`)) fail('The link that opens the app holds another key than the text')
  // Where the link opens nothing, the text is copied from here into the app beside it. An app takes a part of it as well, and shows codes that never count.
  await page.locator('.kd-letters').click()
  const taken = await page.evaluate(() => String(getSelection()))
  if (taken !== letters.match(/.{4}/g)!.join(' ')) fail(`One tap on the text for the app takes ${taken.replace(/\s/g, '').length} of its ${letters.length} letters`)
  await page.fill('#kd-code', '12 34')
  await page.keyboard.press('Enter')
  await page.locator('#kd-problem', { hasText: 'This is no code' }).waitFor({ timeout: 8000 }).catch(() => fail('A slip while it is set up is not named'))
  // As a program does it that fills in codes and does not tell the page.
  await page.locator('#kd-code').evaluate((box, code) => { (box as HTMLInputElement).value = code }, await phone.next())
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.locator('.kd-spares li').nth(9).waitFor({ timeout: 10_000 }).catch(async () => { throw new Error('A code that stands in the box is not taken: ' + (await page.locator('#kd-problem').innerText().catch(() => ''))) })
  await looked('The spare codes')
  await page.getByRole('button', { name: 'Copy' }).click()
  await page.locator('.kd-spares [role=status]', { hasText: 'does not copy' }).waitFor({ timeout: 5000 }).catch(() => fail('Where nothing can be copied the button “Copy” does nothing and says nothing'))
  await page.getByRole('button', { name: /To the admin/ }).click()
  await page.waitForURL(/\/admin\/collections\/enquiries/, { timeout: 20_000 }).catch(() => fail(`After the set-up the person is not led to the page they had asked for, but to ${page.url()}`))
  await ctx.clearCookies()
  await signIn()
  await page.waitForURL(/\/admin\/second-step/, { timeout: 20_000 })
  await page.locator('#kd-code').waitFor()
  await looked('The code')
  await page.fill('#kd-code', await phone.next())
  await page.keyboard.press('Enter')
  await page.waitForURL((u) => u.pathname === '/admin', { timeout: 20_000 }).catch(() => fail(`With the right code the person is not in the admin, but at ${page.url()}`))
  await page.goto(base + '/admin/account')
  await page.getByText('Second step at sign-in').waitFor({ timeout: 20_000 }).catch(() => fail('The page of an account says nothing about its second step'))
  await page.locator('.kd-consent').scrollIntoViewIfNeeded().catch(() => {})
  await page.screenshot({ path: `${shots}/second-step-account.png` })
  // With the keys alone. What comes in place of a button is where one goes on, and what a screen reader reads out.
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Ten new spare codes' }).press('Enter')
  if (!(await at('#kd-code'))) fail('On the page of an account the box for the code opens behind the back of whoever uses the keys')
  await page.fill('#kd-code', await phone.next())
  await page.keyboard.press('Enter')
  await page.locator('.kd-spares li').nth(9).waitFor({ timeout: 10_000 }).catch(() => fail('No new spare codes are made on the page of an account'))
  if (!(await at('.kd-spares h2'))) fail('New spare codes appear on the page of an account, and a screen reader says nothing')
  const sheets = (await page.pdf({ format: 'Letter' })).toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)?.length
  if (sheets !== 1) fail(`Printed from the page of an account the spare codes take ${sheets} sheets`)
  await page.emulateMedia({ media: 'print' })
  const paper = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  if (paper !== 'rgb(255, 255, 255)') fail(`The spare codes are printed on ${paper}: whoever uses the dark theme and prints backgrounds too gets black on black`)
  await ask('nobody')
  await browser.close()
  note('Through the screens of a phone: the picture and the text for the app, a slip, the ten spare codes, the code at the next sign-in, and the page of the account.')
}

/**
 * The second step at sign-in is delivered switched off, and nobody would notice for months if it let somebody past. So it is
 * switched on for a while on the throwaway site, tried from outside and through the screens, and switched off again.
 */
export async function secondStepCheck(base: string, admin: Admin, env: Record<string, string>, more?: { log: () => string; shots: string }) {
  await check('second-step', 'The second step at sign-in: off, nothing is different; on, the password alone opens nothing', async (say) => {
    try {
      await fromOutside(base, admin, say, { env, log: more?.log })
      if (more) await onAPhone(base, admin, say, more.shots)
    } finally {
      // Whatever went wrong, the checks after this one have to be able to sign in.
      await onDatabase(env, `UPDATE site_settings SET second_step = 'nobody'`, 'DELETE FROM second_steps', `DELETE FROM enquiries WHERE name = '${ASKED_BY}'`, 'UPDATE users SET lock_until = NULL, login_attempts = 0, strangers_locked_until = NULL')
    }
  })
}
