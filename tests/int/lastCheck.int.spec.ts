import { getPayload, handleEndpoints, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { noteCheck } from '@/lib/lastCheck'
import config from '@/payload.config'

/** The nightly check of the live site stands outside. What it says comes in through one door, and the house hears of it when there is something to hear. */
let payload: Payload
const SECRET = 'only-the-check-knows-this'
const ask = async (body: unknown, headers: Record<string, string> = { authorization: `Bearer ${SECRET}` }) =>
  handleEndpoints({ config, request: new Request('http://localhost/api/last-check', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }) })
const kept = () => payload.findGlobal({ slug: 'verification', depth: 0 })
const good = { target: 'https://house.test', passed: 19, failed: 0, waiting: 1, finished: true, faults: [], reportUrl: 'https://github.com/house/site/actions/runs/123' }
const links = { id: 'crawl', title: 'Every link leads somewhere', found: '/shop links to /gone, which answers 404 (and 2 more)' }
const words = { id: 'content-rules', title: 'Words the house does not use', found: '/journal says “bespoke solutions”' }
const bad = (...faults: object[]) => ({ ...good, passed: 19 - faults.length, failed: faults.length, faults })
const screen = async (role = 'owner') => renderToStaticMarkup(await Dashboard({ payload, user: { role } as never })).replace(/<!-- -->/g, '')
const night = (n: number) => new Date(Date.UTC(2027, 1, n, 21, 5))

const mail = vi.fn()
beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(async () => {
  vi.stubEnv('CRON_SECRET', SECRET); vi.stubEnv('SMTP_HOST', 'mail.test'); vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
  mail.mockReset().mockResolvedValue(undefined)
  vi.spyOn(payload, 'sendEmail').mockImplementation((m) => mail(m))
  await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@test.invalid' } as never, context: { internal: true } })
  await payload.updateGlobal({ slug: 'verification', data: { checkedAt: null, target: null, passed: null, failed: null, waiting: null, unfinished: false, found: null, reportUrl: null, mailTo: null, everyNight: false, told: null } as never, context: { internal: true } })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

describe('the door for the result', () => {
  it('opens to the check alone', async () => {
    const owner = { email: `door-${Date.now()}@test.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...owner, name: 'Owner', role: 'owner' } as never })
    const { token } = await payload.login({ collection: 'users', data: owner })
    for (const headers of [{}, { authorization: 'Bearer something-else' }, { authorization: 'Bearer ' }, { authorization: `JWT ${token}` }]) expect((await ask(good, headers as never)).status).toBe(401)
    vi.stubEnv('CRON_SECRET', '')
    expect((await ask(good, { authorization: 'Bearer ' })).status).toBe(401)
    expect((await kept()).checkedAt).toBeFalsy()
    expect(mail).not.toHaveBeenCalled()
  })
  it('takes nothing but a result', async () => {
    for (const body of ['', 'null', '7', '[]', '{}', '{"passed":3}', 'not json', { ...good, finished: 'yes' }]) expect((await ask(body)).status, JSON.stringify(body)).toBe(400)
    expect((await ask({ ...good, faults: [{ ...links, found: 'x'.repeat(60_000) }] })).status).toBe(413)
    expect((await kept()).checkedAt).toBeFalsy()
  })
  it('keeps what it says, and nothing in it as more than plain words', async () => {
    expect((await ask({ ...bad({ ...links, title: 'Every\nlink\u202e leads', found: `<script>alert(1)</script>\r\n\r\n${'very '.repeat(200)}` }), waiting: -3, reportUrl: 'https://elsewhere.test/report' })).status).toBe(200)
    const v = await kept()
    expect([v.passed, v.failed, v.waiting, v.unfinished, v.reportUrl]).toEqual([18, 1, 0, false, null])
    expect(v.found).toMatch(/^Every link leads\n<script>alert\(1\)<\/script> very /)
    expect(v.found!.length).toBeLessThan(440)
    expect(Date.now() - Date.parse(v.checkedAt!)).toBeLessThan(60_000)
    expect(await screen()).not.toContain('<script>')
  })
})

describe('the first page of the admin', () => {
  it('says what the last check found, to everybody who works there', async () => {
    expect(await screen()).toContain('No check has been recorded yet.')
    await noteCheck(payload, good)
    expect(await screen('editor')).toMatch(/: nothing failed, 19 passed, 1 waiting\./)
    expect(await screen()).not.toContain('See what it found')
    await noteCheck(payload, bad(links, words))
    expect(await screen('author')).toMatch(/: 2 checks failed, 17 passed, 1 waiting\.[\s\S]*href="\/admin\/globals\/verification">See what it found/)
    expect((await kept()).found).toBe('Every link leads somewhere\n/shop links to /gone, which answers 404 (and 2 more)\n\nWords the house does not use\n/journal says “bespoke solutions”')
    await noteCheck(payload, { ...bad(), finished: false })
    expect(await screen()).toMatch(/: it stopped before the end, 19 passed/)
  })
  it('notices when the check no longer reports', async () => {
    await noteCheck(payload, good, new Date(Date.now() - 2 * 86_400_000))
    expect(await screen()).not.toContain('has not reported since')
    await noteCheck(payload, good, new Date(Date.now() - 3 * 86_400_000))
    expect(await screen()).toContain('It should run every night, and has not reported since.')
  })
})

describe('a mail to the house', () => {
  const subjects = () => mail.mock.calls.map(([m]) => m.subject)
  it('goes out when something new fails, once, and when all is right again', async () => {
    await noteCheck(payload, good, night(1)); expect(mail).not.toHaveBeenCalled()
    await noteCheck(payload, bad(links), night(2))
    await noteCheck(payload, bad(links), night(3))
    await noteCheck(payload, bad(words, links), night(4))
    await noteCheck(payload, bad(links, words), night(5))
    await noteCheck(payload, good, night(6))
    await noteCheck(payload, good, night(7))
    expect(subjects()).toEqual(['Check of the website: 1 check failed', 'Check of the website: 2 checks failed', 'Check of the website: everything is right again'])
    const [first, , last] = mail.mock.calls.map(([m]) => m)
    expect(first.to).toBe('house@test.invalid')
    expect(first.text).toBe(['The check of https://house.test opened every page and found this:', '1. Every link leads somewhere\n/shop links to /gone, which answers 404 (and 2 more)', 'Please pass this on to whoever looks after the site.', 'The whole report, for whoever looks after the site: https://github.com/house/site/actions/runs/123', 'The last result stands on the first page of the admin: https://house.test/admin', 'Kirthi Diamond Jewellery\nEmail: house@test.invalid'].join('\n\n'))
    expect(last.text).toMatch(/found nothing wrong\. What it found before is repaired\./)
    expect(last.text).not.toContain('pass this on')
  })
  it('comes again after a week in which it was not repaired', async () => {
    for (let n = 1; n <= 10; n++) await noteCheck(payload, bad(links), night(n))
    expect(mail).toHaveBeenCalledTimes(2)
  })
  it('says so when the check stopped, and does not call anything right', async () => {
    await noteCheck(payload, { ...bad(links), finished: false }, night(1))
    expect(subjects()).toEqual(['Check of the website: it stopped before the end'])
    expect(mail.mock.calls[0][0].text).toMatch(/stopped before the end, so nobody knows whether everything is right\. Until then it had found this:\n\n1\. Every link/)
    await noteCheck(payload, { ...bad(), finished: false }, night(2))
    expect(mail.mock.lastCall![0].text).not.toMatch(/found this|It did not say/)
  })
  it('goes to whoever is named, and every night if somebody wants it so', async () => {
    await payload.updateGlobal({ slug: 'verification', data: { mailTo: 'care@test.invalid', everyNight: true } as never })
    await noteCheck(payload, good, night(1)); await noteCheck(payload, good, night(2))
    expect(mail.mock.calls.map(([m]) => [m.to, m.subject])).toEqual([1, 2].map(() => ['care@test.invalid', 'Check of the website: nothing failed']))
  })
  it('that could not go is tried again the next night, and nobody counts as told without a mail server', async () => {
    mail.mockRejectedValueOnce(new Error('the server is gone'))
    expect(await noteCheck(payload, bad(links), night(1))).toEqual({ kept: true, told: false })
    expect((await kept()).failed).toBe(1)
    expect(await noteCheck(payload, bad(links), night(2))).toEqual({ kept: true, told: true })
    vi.stubEnv('SMTP_HOST', '')
    expect(await noteCheck(payload, good, night(3))).toEqual({ kept: true, told: false })
    vi.stubEnv('SMTP_HOST', 'mail.test')
    expect(await noteCheck(payload, good, night(4))).toEqual({ kept: true, told: true })
    expect(mail.mock.lastCall![0].subject).toMatch(/everything is right again/)
  })
})
