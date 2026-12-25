import fs from 'node:fs'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { refreshGoldRate } from '@/lib/refreshGoldRate'

let payload: Payload
const table = fs.readFileSync('tests/fixtures/keralagold-table.html', 'utf8')
const month = fs.readFileSync('tests/fixtures/keralagold-table-month.html', 'utf8')
// The fixture is the page as it stood on 2 December 2026; these tests are run "on" a day by rewriting its dates.
const today = () => { const d = new Date(Date.now() + 5.5 * 3600_000); return `${d.getUTCDate()}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}-${String(d.getUTCFullYear()).slice(2)}` }
const pageWith = (rate: string) => table.replaceAll('2-Dec-26', today()).replace('Rs. 11,615', `Rs. ${rate}`)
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
    await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 11640 } })
    expect((await refreshGoldRate(payload, serve(month), new Date('2026-12-25T10:30:00+05:30'))).outcome).toBe('applied')
    const r = await rate()
    expect([r.rate22, r.rateDate?.slice(0, 10), r.session ?? null, r.problem ?? null]).toEqual([11665, '2026-12-25', null, null])
    await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 12400 } })
  })
  it('keeps the owner’s own 18kt figure when he sets one', async () => {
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
