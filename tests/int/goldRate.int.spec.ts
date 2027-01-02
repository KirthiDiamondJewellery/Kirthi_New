import fs from 'node:fs'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import { indiaDate } from '@/lib/india'
import { PRICED } from '@/hooks/revalidate'
import { warningAbout } from '@/lib/goldRate'
import { refreshGoldRate } from '@/lib/refreshGoldRate'

const refreshed = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath: refreshed }))

let payload: Payload
const table = fs.readFileSync('tests/fixtures/keralagold-table.html', 'utf8')
const month = fs.readFileSync('tests/fixtures/keralagold-table-month.html', 'utf8')
// The fixture is the page as it stood on 2 December 2026; these tests are run "on" a day by rewriting its dates.
const today = (at = Date.now()) => { const d = new Date(at + 5.5 * 3600_000); return `${d.getUTCDate()}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}-${String(d.getUTCFullYear()).slice(2)}` }
const pageWith = (rate: string, at?: number) => table.replaceAll('2-Dec-26', today(at)).replace('Rs. 11,615', `Rs. ${rate}`)
const serve = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch
const rate = () => payload.findGlobal({ slug: 'gold-rate' })

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('the daily gold rate', () => {
  it('applies the first reading and works out 18kt and 24kt from it', async () => {
    expect((await refreshGoldRate(payload, serve(pageWith('11,615')))).outcome).toBe('applied')
    const r = await rate()
    expect([r.rate22, r.rate18, r.rate24]).toEqual([11615, 9510, 12680])
    expect(r.session).toBe('Afternoon')
  })
  it('does nothing when the rate has not changed', async () => expect((await refreshGoldRate(payload, serve(pageWith('11,615')))).outcome).toBe('unchanged'))
  it('applies a normal move', async () => {
    expect((await refreshGoldRate(payload, serve(pageWith('11,700')))).outcome).toBe('applied')
    expect((await rate()).rate22).toBe(11700)
  })
  it('holds a jump of more than 3%, keeps the old prices, and applies it only when confirmed', async () => {
    const res = await refreshGoldRate(payload, serve(pageWith('12,400')))
    expect(res.outcome).toBe('held')
    let r = await rate()
    expect(r.rate22).toBe(11700)
    expect(r.heldRate22).toBe(12400)
    r = await payload.updateGlobal({ slug: 'gold-rate', data: { applyHeld: true } })
    expect([r.rate22, r.heldRate22 ?? null, r.applyHeld]).toEqual([12400, null, false])
    expect(r.rate18).toBe(10155)
  })
  it('asks nobody any more about a wrong figure that the source has put right itself', async () => {
    expect((await refreshGoldRate(payload, serve(pageWith('13,400')))).outcome).toBe('held')
    expect((await rate()).heldRate22).toBe(13400)
    expect((await refreshGoldRate(payload, serve(pageWith('12,400')))).outcome).toBe('unchanged')
    const r = await rate()
    expect([r.rate22, r.heldRate22 ?? null, r.heldReason ?? null, r.heldDate ?? null, r.heldSession ?? null]).toEqual([12400, null, null, null, null])
  })
  it('keeps the last good rate and records why when the page cannot be read', async () => {
    expect((await refreshGoldRate(payload, serve('Service unavailable', 503))).outcome).toBe('failed')
    expect((await refreshGoldRate(payload, serve('<html>redesigned</html>'))).outcome).toBe('failed')
    const r = await rate()
    expect(r.rate22).toBe(12400)
    expect(r.problem).toMatch(/no reading for today|layout has changed/)
  })
  it('waits without an alarm until the day’s rate comes out, and says so if it is still missing at noon', async () => {
    const before = (await rate()).rate22
    expect((await refreshGoldRate(payload, serve(month), new Date('2026-12-26T09:00:00+05:30'))).outcome).toBe('waiting')
    expect([(await rate()).rate22, (await rate()).problem ?? null]).toEqual([before, null])
    expect((await refreshGoldRate(payload, serve(month), new Date('2026-12-26T13:00:00+05:30'))).outcome).toBe('failed')
    expect([(await rate()).rate22, (await rate()).problem]).toEqual([before, expect.stringContaining('its last is for 25 December')])
  })
  it('applies the reading of a day that has only one, and leaves the time of day empty', async () => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 11640, sure: true } })
    expect((await refreshGoldRate(payload, serve(month), new Date('2026-12-25T10:30:00+05:30'))).outcome).toBe('applied')
    const r = await rate()
    expect([r.rate22, r.rateDate?.slice(0, 10), r.session ?? null, r.problem ?? null]).toEqual([11665, '2026-12-25', null, null])
    await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 12400, sure: true } })
  })
  it('keeps the owner’s own 18kt figure when one is set', async () => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { own18: true, rate18: 10000 } })
    await refreshGoldRate(payload, serve(pageWith('12,450')))
    const r = await rate()
    expect([r.rate22, r.rate18]).toEqual([12450, 10000])
  })
  it('does not read at all when automatic reading is switched off', async () => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: false } })
    expect((await refreshGoldRate(payload, serve(pageWith('12,500')))).outcome).toBe('off')
    expect((await rate()).rate22).toBe(12450)
  })
})

describe('a rate typed by hand', () => {
  const type = (data: Record<string, unknown>) => payload.updateGlobal({ slug: 'gold-rate', data: data as never })
  const saved = async () => { const r = await rate(); return [r.rate22, r.rate18, r.rateDate?.slice(0, 10)] }
  const yesterday = () => new Date(Date.now() - 86400_000).toISOString().slice(0, 10)
  beforeEach(async () => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: true, own18: false, rate22: 11600, rateDate: `${yesterday()}T00:00:00.000Z`, session: null, heldRate22: null, keepDays: 3 }, context: { internal: true } })
  })

  it('counts for today, and brings the other purities with it', async () => {
    await type({ rate22: 11700 })
    expect(await saved()).toEqual([11700, 9580, indiaDate(new Date())])
  })
  it('is refused when it is far from the last rate, until the person says that it is right', async () => {
    await expect(type({ rate22: 1170 })).rejects.toThrow(/price of a gram/)
    await expect(type({ rate22: 116000 })).rejects.toThrow(/price of a gram/)
    await expect(type({ rate22: 16100 })).rejects.toThrow(/38\.8% above the last rate, Rs 11,600/)
    expect((await saved())[0]).toBe(11600)
    const after = await type({ rate22: 12400, sure: true }) as unknown as Record<string, unknown>
    expect([after.rate22, after.sure]).toEqual([12400, false])
  })
  it('asks the same about an 18kt figure of one’s own', async () => {
    await expect(type({ own18: true, rate18: 11600 })).rejects.toThrow(/18kt/)
    await type({ own18: true, rate18: 9545 })
    expect((await saved())[1]).toBe(9545)
  })
  it('cannot be for a day that has not come', async () => {
    await expect(type({ rateDate: '2099-01-01T12:00:00.000Z' })).rejects.toThrow(/has not come/)
  })
  it('does not undo a reading that came while the page stood open', async () => {
    // The form was opened at 11,600; the rate was then read; the person only switches something else and saves.
    expect((await refreshGoldRate(payload, serve(pageWith('11,615')))).outcome).toBe('applied')
    await type({ rate22: 11600, rateDate: `${yesterday()}T00:00:00.000Z`, seen22: 11600, keepDays: 4 })
    const r = await rate()
    expect([r.rate22, r.rateDate?.slice(0, 10), r.keepDays]).toEqual([11615, indiaDate(new Date()), 4])
  })
  it('a held reading that is confirmed keeps the day on which it was read', async () => {
    // Yesterday, and not a day of the calendar: a rate older than three days is refused, so this test would be right for three days only.
    const yesterday = new Date(Date.now() - 86_400_000)
    await type({ rate22: 11000, sure: true })
    expect((await refreshGoldRate(payload, serve(pageWith('11,665', yesterday.getTime())), yesterday)).outcome).toBe('held')
    const r = await payload.updateGlobal({ slug: 'gold-rate', data: { applyHeld: true } })
    expect([r.rate22, r.rateDate?.slice(0, 10)]).toEqual([11665, indiaDate(yesterday)])
  })
})

describe('what a reading sets off', () => {
  const today0 = () => `${indiaDate(new Date())}T00:00:00.000Z`
  const rows = async () => (await payload.find({ collection: 'audit-log', where: { area: { equals: 'gold-rate' } }, sort: '-id', limit: 1 })).docs[0]
  const count = async () => (await payload.count({ collection: 'audit-log', where: { area: { equals: 'gold-rate' } } })).totalDocs
  const start = async (data: Record<string, unknown> = {}) => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: true, own18: false, rate22: 11600, rateDate: today0(), heldRate22: null, warned: null, problem: null, warnTo: 'rates@test.invalid', ...data } as never, context: { internal: true } })
    refreshed.mockClear()
    vi.stubEnv('SMTP_HOST', 'mail.test')
  }

  it('refreshes the pages with prices when the rate changed, and no page at all when it did not', async () => {
    await start()
    await refreshGoldRate(payload, serve(pageWith('11,615')))
    expect(refreshed.mock.calls).toEqual([[PRICED, 'page']])
    expect(fs.existsSync(`src/app${PRICED}/page.tsx`)).toBe(true)
    refreshed.mockClear()
    expect((await refreshGoldRate(payload, serve(pageWith('11,615')))).outcome).toBe('unchanged')
    expect(refreshed).not.toHaveBeenCalled()
  })
  it('refreshes them as well when a reading is held, and when it has ended: while one is held no piece with gold can be bought', async () => {
    await start()
    expect((await refreshGoldRate(payload, serve(pageWith('12,400')))).outcome).toBe('held')
    expect(refreshed.mock.calls).toEqual([[PRICED, 'page']])
    refreshed.mockClear()
    expect((await refreshGoldRate(payload, serve(pageWith('11,600')))).outcome).toBe('unchanged')
    expect((await rate()).heldRate22 ?? null).toBeNull()
    expect(refreshed.mock.calls).toEqual([[PRICED, 'page']])
  })
  it('writes both figures into the log, and nothing when nothing changed', async () => {
    await start()
    const before = await count()
    await refreshGoldRate(payload, serve(pageWith('11,615')))
    expect(await count()).toBe(before + 1)
    expect((await rows()).title).toContain('11,600 to 11,615')
    await refreshGoldRate(payload, serve(pageWith('11,615')))
    await refreshGoldRate(payload, serve('gone', 500))
    expect(await count()).toBe(before + 1)
  })
  it('writes into the log that the address for warnings was changed, and not the address', async () => {
    await start()
    await payload.updateGlobal({ slug: 'gold-rate', data: { warnTo: 'anita@home.invalid' } as never })
    expect((await rows()).title).toBe('Gold rate: address for warnings changed')
  })
  it('writes into the log that somebody let the same rate count for another day, and who it was', async () => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: false, rate22: 11700, rateDate: '2026-12-22T00:00:00.000Z' } as never, context: { internal: true } })
    const user = (await payload.create({ collection: 'users', data: { email: `rates-${Date.now()}@test.invalid`, password: 'a-long-phrase-A1', name: 'Rates', role: 'owner' } as never })) as { id: number; email: string }
    await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 11700 } as never, user: { ...user, collection: 'users' } as never })
    const line = await rows()
    expect([line.title, line.userEmail]).toEqual([expect.stringMatching(/day of the rate 22 December 2026 to \d+ \w+ \d{4}$/), user.email])
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: true } as never, context: { internal: true } })
  })
  it('does not take a warning for told while there is no mail server, and sends it as soon as there is one', async () => {
    await start()
    vi.stubEnv('SMTP_HOST', '')
    const mail = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await refreshGoldRate(payload, serve(pageWith('12,400')))
    expect(mail).not.toHaveBeenCalled()
    expect((await payload.findGlobal({ slug: 'gold-rate' })).warned).toBeFalsy()
    vi.stubEnv('SMTP_HOST', 'mail.test')
    await refreshGoldRate(payload, serve(pageWith('12,400')))
    expect(mail).toHaveBeenCalledTimes(1)
    mail.mockRestore()
  })
  it('tells the house once about a held reading, and again when another one is held', async () => {
    await start()
    const mail = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await refreshGoldRate(payload, serve(pageWith('12,400')))
    await refreshGoldRate(payload, serve(pageWith('12,400')))
    expect(mail).toHaveBeenCalledTimes(1)
    expect(mail.mock.calls[0][0]).toMatchObject({ to: 'rates@test.invalid' })
    expect(String(mail.mock.calls[0][0].text)).toMatch(/Rs 12,400[\s\S]*\/admin\/globals\/gold-rate/)
    await refreshGoldRate(payload, serve(pageWith('12,450')))
    expect(mail).toHaveBeenCalledTimes(2)
    mail.mockRestore()
  })
  it('tells the house when the day passed noon without a reading, and tries again if the mail could not go', async () => {
    await start({ rateDate: '2026-12-25T00:00:00.000Z' })
    const mail = vi.spyOn(payload, 'sendEmail').mockRejectedValueOnce(new Error('no mail server')).mockResolvedValue(undefined as never)
    const at = (clock: string) => refreshGoldRate(payload, serve('down', 503), new Date(`2026-12-26T${clock}:00+05:30`))
    await at('12:15'); expect(mail).toHaveBeenCalledTimes(0)
    await at('15:15'); expect(mail).toHaveBeenCalledTimes(1)
    await at('16:15'); expect(mail).toHaveBeenCalledTimes(2)
    await at('17:15'); expect(mail).toHaveBeenCalledTimes(2)
    mail.mockRestore()
  })
  it('refreshes the pages once the rate has become too old to make prices, so the old ones go', async () => {
    await start({ rateDate: '2026-12-25T00:00:00.000Z' })
    const mail = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await refreshGoldRate(payload, serve('down', 503), new Date('2026-12-28T09:15:00+05:30'))
    expect(refreshed).not.toHaveBeenCalled()
    await refreshGoldRate(payload, serve('down', 503), new Date('2026-12-29T09:15:00+05:30'))
    expect(refreshed).toHaveBeenCalledWith(PRICED, 'page')
    expect(String(mail.mock.lastCall?.[0].subject)).toMatch(/not shown/)
    mail.mockRestore()
  })
  it('is not for visitors: the page shows the price, not the notes of the house', async () => {
    await expect(payload.findGlobal({ slug: 'gold-rate', overrideAccess: false })).rejects.toThrow()
  })
})

describe('what a person says about the rate stands', () => {
  const day = (ago = 0) => indiaDate(new Date(Date.now() - ago * 86400_000)), at = (ago = 0) => `${day(ago)}T00:00:00.000Z`
  const type = (data: Record<string, unknown>) => payload.updateGlobal({ slug: 'gold-rate', data: data as never })
  const now = async () => { const r = await rate(); return [r.rate22, r.rateDate?.slice(0, 10), r.heldRate22 ?? null] }
  const start = (data: Record<string, unknown> = {}) => payload.updateGlobal({ slug: 'gold-rate', data: { automatic: true, own18: false, own18For: null, rate22: 11700, rateDate: at(1), session: null, heldRate22: null, heldReason: null, heldDate: null, overruled: null, keepDays: 3, warnTo: null, ...data } as never, context: { internal: true } })

  it('a held reading that was answered with another figure does not come back an hour later', async () => {
    await start()
    expect((await refreshGoldRate(payload, serve(pageWith('12,100')))).outcome).toBe('held')
    await type({ rate22: 11800 })
    expect(await now()).toEqual([11800, day(), null])
    // Seen from 11,800 the same figure is only 2.5% away, so without a memory it would be used by itself.
    expect((await refreshGoldRate(payload, serve(pageWith('12,100')))).outcome).toBe('unchanged')
    expect(await now()).toEqual([11800, day(), null])
    // A figure the source has not given before is judged as always.
    expect((await refreshGoldRate(payload, serve(pageWith('11,850')))).outcome).toBe('applied')
    expect((await now())[0]).toBe(11850)
  })
  it('a figure typed over the one the source gave today stays until the source gives another one', async () => {
    await start()
    expect((await refreshGoldRate(payload, serve(pageWith('11,750')))).outcome).toBe('applied')
    await type({ rate22: 11800 })
    await type({ rate22: 11820 })
    expect((await refreshGoldRate(payload, serve(pageWith('11,750')))).outcome).toBe('unchanged')
    expect((await now())[0]).toBe(11820)
    expect((await refreshGoldRate(payload, serve(pageWith('11,760')))).outcome).toBe('applied')
    expect((await now())[0]).toBe(11760)
  })
  it('by hand: the same figure saved again is today’s rate, and a change of a setting is not', async () => {
    await start({ automatic: false, rateDate: at(3) })
    await type({ warnTo: 'rates@test.invalid' })
    expect((await now())[1]).toBe(day(3))
    // The form sends everything it holds, and the figure was typed again as it was.
    const form = await rate()
    await type({ rate22: 11700, rateDate: form.rateDate, seen22: form.seen22, automatic: false, warnTo: 'rates@test.invalid', keepDays: 3 })
    expect(await now()).toEqual([11700, day(), null])
  })
  it('a rate or its day cannot be emptied, nor be zero, because every price would go', async () => {
    await start()
    for (const [data, says] of [[{ rate22: null }, /22kt/], [{ rate22: 0 }, /22kt/], [{ rateDate: null }, /day/], [{ rate22: null, rateDate: null }, /22kt/]] as const) await expect(type(data), JSON.stringify(data)).rejects.toThrow(says)
    expect(await now()).toEqual([11700, day(1), null])
  })
  it('“Use this rate” means the figure on the screen, not one that was read since', async () => {
    await start()
    await refreshGoldRate(payload, serve(pageWith('12,100')))
    await refreshGoldRate(payload, serve(pageWith('15,900')))
    await expect(type({ applyHeld: true, heldRate22: 12100 })).rejects.toThrow(/Rs 15,900/)
    expect(await now()).toEqual([11700, day(1), 15900])
    // The source took it back meanwhile: there is nothing left to use.
    await refreshGoldRate(payload, serve(pageWith('11,700')))
    await expect(type({ applyHeld: true, heldRate22: 15900 })).rejects.toThrow(/no longer/)
    expect((await now())[0]).toBe(11700)
    await refreshGoldRate(payload, serve(pageWith('12,100')))
    await type({ applyHeld: true, heldRate22: 12100 })
    expect((await now())[0]).toBe(12100)
  })
  it('a figure typed while the page is being read is not written over, nor is the switch', async () => {
    const slowly = (then: () => Promise<unknown>, figure: string) => (async () => { await then(); return new Response(pageWith(figure)) }) as unknown as typeof fetch
    await start()
    expect((await refreshGoldRate(payload, slowly(() => type({ rate22: 11800, automatic: false }), '11,650'))).outcome).toBe('off')
    expect((await now())[0]).toBe(11800)
    await start()
    await refreshGoldRate(payload, slowly(() => type({ rate22: 11800 }), '11,650'))
    expect((await now())[0]).toBe(11800)
    // Nor an hour later, when the source still says what it said while the figure was typed.
    expect((await refreshGoldRate(payload, serve(pageWith('11,650')))).outcome).toBe('unchanged')
    expect((await now())[0]).toBe(11800)
  })
})

describe('a slip, or a page that stood open', () => {
  const day = (ago = 0) => indiaDate(new Date(Date.now() - ago * 86400_000)), at = (ago = 0) => `${day(ago)}T00:00:00.000Z`
  const type = (data: Record<string, unknown>) => payload.updateGlobal({ slug: 'gold-rate', data: data as never })
  const now = async () => { const r = await rate(); return [r.rate22, r.rateDate?.slice(0, 10), r.heldRate22 ?? null] }
  const internal = (data: Record<string, unknown> = {}) => payload.updateGlobal({ slug: 'gold-rate', data: data as never, context: { internal: true } })
  const start = (data: Record<string, unknown> = {}) => internal({ automatic: true, own18: false, own18For: null, rate22: 11000, rate18: 9005, rateDate: at(1), session: null, heldRate22: null, heldDate: null, heldReason: null, overruled: null, problem: null, keepDays: 3, warnTo: null, ...data })

  it('a figure typed beside “Use this rate” is asked about, because only one of the two can be meant', async () => {
    await start({ heldRate22: 11500, heldDate: at() })
    await expect(type({ rate22: 11200, applyHeld: true, heldRate22: 11500 })).rejects.toThrow('You typed Rs 11,200 and also ticked “Use this rate” for Rs 11,500. Do one or the other.')
    expect(await now()).toEqual([11000, day(1), 11500])
    await type({ rate22: 11500, applyHeld: true, heldRate22: 11500 })
    expect(await now()).toEqual([11500, day(), null])
  })
  it('a day that would take every price off the site is refused, and is named with its year', async () => {
    await start()
    const lastYear = `${Number(day().slice(0, 4)) - 1}${day(1).slice(4)}T12:00:00.000Z`, year = lastYear.slice(0, 4)
    for (const data of [{ rate22: 11100, rateDate: lastYear }, { rateDate: lastYear }, { rateDate: at(4) }]) await expect(type(data), JSON.stringify(data)).rejects.toThrow(/longer ago than the 3 days a rate may be used/)
    await expect(type({ rateDate: lastYear })).rejects.toThrow(new RegExp(`This rate is for \\d+ [A-Z][a-z]+ ${year},`))
    // Three days ago still makes prices, and a rate that is old already does not keep anybody from changing something else.
    await type({ rate22: 11100, rateDate: at(3) })
    expect(await now()).toEqual([11100, day(3), null])
    await start({ rateDate: at(20) })
    await type({ warnTo: 'rates@test.invalid' })
    // Nor can a reading be taken over that has waited for longer than a rate may be used.
    await start({ rateDate: at(20), heldRate22: 11500, heldDate: at(8) })
    await expect(type({ applyHeld: true })).rejects.toThrow(/type today’s rate/)
  })
  it('a rate read since, which nobody has looked at, stays as it was read, with its day', async () => {
    await start({ rate22: 11100, rateDate: at(1) })
    await type({ rate22: 11000, rateDate: at(2), seen22: 11000, rate18: 9005 })
    expect(await now()).toEqual([11100, day(1), null])
    // The same figure was read for the next day meanwhile: the old day does not come back with the old page.
    await start({ rateDate: at(1) })
    const open = await rate()
    await internal({ rateDate: at() })
    await type({ ...open, warnTo: 'rates@test.invalid' })
    expect(await now()).toEqual([11000, day(), null])
    // Opened after the last reading, an earlier day is meant.
    await type({ ...(await rate()), rateDate: at(1) })
    expect(await now()).toEqual([11000, day(1), null])
  })
  it('what the site has noted down itself stays, whatever a page sends that was opened before', async () => {
    await start()
    const form = await rate(), NOTES = ['readAt', 'problem', 'heldRate22', 'heldReason', 'heldDate', 'heldSession', 'warned', 'overruled', 'session'] as const
    const notes = async () => { const r = await rate(); return Object.fromEntries(NOTES.map((k) => [k, r[k] ?? null])) }
    await internal({ readAt: at(), problem: 'The rate page answered 503.', heldRate22: 11500, heldReason: 'It is far from the last one.', heldDate: at(), heldSession: 'Morning', warned: 'held 11500', overruled: `${day()} 11300`, session: 'Afternoon' })
    const before = await notes()
    await type({ ...form, warnTo: 'rates@test.invalid' })
    expect([await notes(), (await rate()).warnTo]).toEqual([before, 'rates@test.invalid'])
  })
  it('of two readings at once the later one counts, and neither is taken for a person', async () => {
    await start()
    const other = (async () => { await refreshGoldRate(payload, serve(pageWith('11,100'))); return new Response(pageWith('11,150')) }) as unknown as typeof fetch
    expect(await refreshGoldRate(payload, other)).toMatchObject({ outcome: 'applied' })
    expect([await now(), (await rate()).overruled ?? null]).toEqual([[11150, day(), null], null])
  })
  it('what went wrong is said in words for people, with the time in India', async () => {
    await start()
    const said = async (fetcher: () => Promise<Response>) => { await refreshGoldRate(payload, fetcher as unknown as typeof fetch, new Date('2026-12-26T13:05:00+05:30')); return (await rate()).problem }
    expect(await said(async () => { throw new TypeError('fetch failed') })).toBe('The rate page could not be reached (26 December 2026 at 1:05 pm).')
    expect(await said(async () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError') })).toBe('The rate page did not answer in time (26 December 2026 at 1:05 pm).')
    expect(await said(async () => new Response('', { status: 503 }))).toBe('The rate page answered 503 (26 December 2026 at 1:05 pm).')
    expect(await said(async () => new Response('31-Feb-26 Rs. 11,000 45-Dec-26 Rs. 11,000 2-Xyz-26 Rs. 11,000'))).toMatch(/^The rate page could not be understood/)
  })
})

describe('an 18kt figure of one’s own', () => {
  const type = (data: Record<string, unknown>) => payload.updateGlobal({ slug: 'gold-rate', data: data as never })
  const start = (data: Record<string, unknown> = {}) => payload.updateGlobal({ slug: 'gold-rate', data: { automatic: true, own18: false, own18For: null, rate22: 10000, rateDate: `${indiaDate(new Date())}T00:00:00.000Z`, heldRate22: null, overruled: null, keepDays: 3, warnTo: null, ...data } as never, context: { internal: true } })

  it('is named as old once the 22kt rate has moved away from the day it was entered, and stays in use until then', async () => {
    await start()
    await type({ own18: true, rate18: 8100 })
    expect(warningAbout(await rate())).toBeNull()
    await start({ own18: true, rate18: 8100, own18For: 10000, rate22: 10250 })
    expect(warningAbout(await rate())).toBeNull()
    await start({ own18: true, rate18: 8100, own18For: 10000, rate22: 11500 })
    const w = warningAbout(await rate())!
    expect(w.title).toMatch(/18kt/)
    expect(w.text).toMatch(/Rs 8,100[\s\S]*Rs 10,000[\s\S]*Rs 11,500/)
  })
  it('is asked about again when it is saved far from what it was entered for, and not when it still fits', async () => {
    await start({ own18: true, rate18: 8100, own18For: 10000, rate22: 11500 })
    await expect(type({ warnTo: 'rates@test.invalid' })).rejects.toThrow(/18kt/)
    await expect(type({ warnTo: 'rates@test.invalid', sure: true })).rejects.toThrow(/“My 18kt figure is right”/)
    await type({ sure18: true })
    expect([(await rate()).rate18, warningAbout(await rate())]).toEqual([8100, null])
    await type({ warnTo: 'rates@test.invalid' }) // answered, so nobody is asked twice
    await type({ rate18: 9400 })
    expect([(await rate()).rate18, warningAbout(await rate())]).toEqual([9400, null])
  })
  it('does not stand in the way of a held reading, whose box is not on the screen then', async () => {
    await start({ own18: true, rate18: 8180, own18For: 10000, heldRate22: 11500, heldDate: `${indiaDate(new Date())}T00:00:00.000Z` })
    await type({ applyHeld: true })
    const r = await rate()
    expect([r.rate22, r.rate18, warningAbout(r)?.title]).toEqual([11500, 8180, expect.stringMatching(/18kt/)])
  })
  it('can be confirmed without a word about the 22kt rate: that keeps its day, and a reading goes on waiting', async () => {
    const yesterday = `${indiaDate(new Date(Date.now() - 86400_000))}T00:00:00.000Z`, today = `${indiaDate(new Date())}T00:00:00.000Z`
    await start({ own18: true, rate18: 8100, own18For: 10000, rate22: 11000, rateDate: yesterday, heldRate22: 11500, heldDate: today })
    await type({ sure18: true })
    const r = await rate()
    expect([r.rate22, r.rateDate?.slice(0, 10), r.heldRate22, r.overruled ?? null, r.own18For, r.sure18]).toEqual([11000, yesterday.slice(0, 10), 11500, null, 11000, false])
  })
  it('does not vanish without a word when its tick was forgotten, and is asked about by itself', async () => {
    await start()
    await expect(type({ rate18: 8100 })).rejects.toThrow(/You typed an 18kt figure, Rs 8,100\. Tick “Use my own 18kt figure” to use it, or empty the box/)
    await type({ rate18: null })
    expect((await rate()).rate18).toBe(8190)
    // One yes answers one question. Both are asked at once, and a slip that can be no price at all is not asked about.
    const both = { rate22: 11500, own18: true, rate18: 4200 }
    await expect(type(both)).rejects.toThrow(/Rs 11,500 is 15\.0% above.*“This rate is right”.*Rs 4,200, is 55\.4% below.*“My 18kt figure is right”/)
    await expect(type({ ...both, sure: true })).rejects.toThrow(/^Your 18kt figure/)
    await expect(type({ ...both, rate18: 942, sure: true, sure18: true })).rejects.toThrow(/Rs 942 cannot be the price of a gram of 18kt gold/)
    expect([(await rate()).rate22, (await rate()).own18]).toEqual([10000, false])
  })
  it('goes when the tick goes, together with the memory of it', async () => {
    await start({ own18: true, rate18: 8100, own18For: 10000, rate22: 11500 })
    await type({ own18: false })
    const r = await rate()
    expect([r.rate18, (r as { own18For?: number | null }).own18For ?? null, warningAbout(r)]).toEqual([9415, null, null])
  })
})
