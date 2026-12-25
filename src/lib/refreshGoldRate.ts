import type { Payload } from 'payload'
import { answered } from '@/hooks/goldRate'
import { refreshPrices } from '@/hooks/revalidate'
import { dayName, decideRate, GOLD_RATE_SOURCE, ratesFrom22, ratesToday, readingsIn, warningAbout, type Reading } from './goldRate'
import { indiaDate, indiaHour, momentInWords } from './india'
import { sendMail } from './mailFoot'

type Outcome = { outcome: 'applied' | 'unchanged' | 'held' | 'waiting' | 'failed' | 'off'; detail: string }

/** What the timed call does: reads the rate, and then tells the house if something about it needs a person. */
export async function refreshGoldRate(payload: Payload, fetcher: typeof fetch = fetch, now = new Date()): Promise<Outcome> {
  const result = await readTheRate(payload, fetcher, now)
  const rate = await payload.findGlobal({ slug: 'gold-rate', depth: 0 })
  // A page built while the rate was good must not go on showing its price.
  if (rate.rate22 && !ratesToday(rate, now)) await refreshPrices()
  const w = warningAbout(rate, now)
  // Without a mail server nobody is told, so nothing is marked as told either: the warning goes out when there is one.
  const to = w && w.key !== rate.warned && process.env.SMTP_HOST ? rate.warnTo || (await payload.findGlobal({ slug: 'site-settings', depth: 0 })).email : null
  if (w && to) {
    try {
      await sendMail(payload, { to, subject: `Gold rate: ${w.title.charAt(0).toLowerCase()}${w.title.slice(1)}`, text: `${w.text}\n\nOpen the gold rate: ${(process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')}/admin/globals/gold-rate` })
      await payload.updateGlobal({ slug: 'gold-rate', data: { warned: w.key }, context: { internal: true } })
    } catch (e) {
      // Not marked as told, so the next call tries again.
      payload.logger.error({ err: e }, 'A warning about the gold rate could not be sent.')
    }
  }
  return result
}

/** Why the page could not be read, for people. What the machine says about its network is for the server's log. */
const inWords = (e: Error) => (e.name === 'TimeoutError' ? 'The rate page did not answer in time.' : e instanceof TypeError ? 'The rate page could not be reached.' : e.message)

/**
 * Reads the day's rate and applies it, holds it, or records why it could not be read.
 * Prices never move on a reading that failed or looks wrong: they stay at the last good rate, for as many days as the house allows.
 * After that no price is shown.
 */
async function readTheRate(payload: Payload, fetcher: typeof fetch, now: Date): Promise<Outcome> {
  const stored = () => payload.findGlobal({ slug: 'gold-rate', depth: 0 })
  const off: Outcome = { outcome: 'off', detail: 'Automatic reading is switched off.' }
  const before = await stored()
  if (before.automatic === false) return off
  const save = (data: Record<string, unknown>) => payload.updateGlobal({ slug: 'gold-rate', data: { readAt: now.toISOString(), ...data } as never, context: { internal: true } })
  const today = indiaDate(now)
  let read: Reading | undefined, problem: string | undefined, waiting: string | undefined
  try {
    const res = await fetcher(GOLD_RATE_SOURCE, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; jewellery-site daily rate reader)' }, signal: AbortSignal.timeout(15000), cache: 'no-store' })
    if (!res.ok) throw new Error(`The rate page answered ${res.status}.`)
    const readings = readingsIn(await res.text())
    const last = readings.at(-1)
    if (!last) throw new Error('The rate page could not be understood: its layout has changed.')
    read = readings.filter((r) => r.date === today).at(-1)
    if (!read) {
      const lastDay = dayName(last.date, now)
      // The day's rate comes out during the morning. Until then the page ends with yesterday's, and nothing is wrong.
      if (indiaHour(now) < 12 && Date.parse(today) - Date.parse(last.date) === 86400_000) waiting = `Today's rate is not out yet. Prices stay at the rate for ${lastDay}.`
      else throw new Error(`The rate page has no reading for today; its last is for ${lastDay}.`)
    }
  } catch (e) {
    problem = inWords(e as Error)
    payload.logger.warn({ err: e }, 'The gold rate could not be read.')
  }
  // The page may take seconds to answer. What a person saved in the meantime counts, not what was there before.
  const current = await stored()
  if (current.automatic === false) return off
  if (problem) { await save({ problem: `${problem.replace(/\.$/, '')} (${momentInWords(now.toISOString())}).` }); return { outcome: 'failed', detail: problem } }
  if (!read) { await save({ problem: null }); return { outcome: 'waiting', detail: waiting! } }
  // The latest reading decides. A figure that was held before it has been put right by the source itself, and waits for nobody any more.
  const nothingHeld = { heldRate22: null, heldReason: null, heldDate: null, heldSession: null, problem: null }, reading = answered(read.date, read.rate22)
  if (read.rate22 === current.rate22 && current.rateDate?.slice(0, 10) === read.date) { await save(nothingHeld); return { outcome: 'unchanged', detail: `Still ${read.rate22}.` } }
  // Somebody has seen this figure and entered another one. It stays until the source says something new. What changed
  // while the page was being read is theirs as well, unless it was another reading, which leaves its time.
  const meanwhile = current.readAt === before.readAt && (current.rate22 !== before.rate22 || current.rateDate !== before.rateDate)
  if (meanwhile || current.overruled === reading) { await save({ ...nothingHeld, overruled: reading }); return { outcome: 'unchanged', detail: `The page says ${read.rate22}. The rate entered by hand, ${current.rate22}, stays.` } }
  const decision = decideRate(current.rate22, read.rate22)
  if (!decision.apply) { await save({ heldRate22: read.rate22, heldReason: decision.reason, heldDate: `${read.date}T00:00:00.000Z`, heldSession: read.session, problem: null }); return { outcome: 'held', detail: decision.reason! } }
  const r = ratesFrom22(read.rate22)
  await save({ rate22: r.rate22, rate24: r.rate24, ...(current.own18 ? {} : { rate18: r.rate18 }), rateDate: `${read.date}T00:00:00.000Z`, session: read.session, overruled: null, ...nothingHeld })
  return { outcome: 'applied', detail: `22kt ${r.rate22}, 18kt ${current.own18 ? current.rate18 : r.rate18}.` }
}
