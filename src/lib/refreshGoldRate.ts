import type { Payload } from 'payload'
import { decideRate, GOLD_RATE_SOURCE, ratesFrom22, readKeralaGold } from './goldRate'

/**
 * Reads the day's rate and applies it, holds it, or records why it could not be read.
 * Prices never move on a reading that failed or looks wrong: they stay at the last good rate.
 */
export async function refreshGoldRate(payload: Payload, fetcher: typeof fetch = fetch): Promise<{ outcome: 'applied' | 'unchanged' | 'held' | 'failed' | 'off'; detail: string }> {
  const current = await payload.findGlobal({ slug: 'gold-rate', depth: 0 })
  if (current.automatic === false) return { outcome: 'off', detail: 'Automatic reading is switched off.' }
  const now = new Date()
  const save = (data: Record<string, unknown>) => payload.updateGlobal({ slug: 'gold-rate', data: { readAt: now.toISOString(), ...data } as never, context: { internal: true } })
  let read: ReturnType<typeof readKeralaGold> = null
  try {
    const res = await fetcher(GOLD_RATE_SOURCE, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; jewellery-site daily rate reader)' }, signal: AbortSignal.timeout(15000), cache: 'no-store' })
    if (!res.ok) throw new Error(`The rate page answered ${res.status}.`)
    read = readKeralaGold(await res.text(), now)
    if (!read) throw new Error('The rate page had no reading for today, or its layout has changed.')
  } catch (e) {
    const detail = (e as Error).message
    await save({ problem: `${now.toISOString().slice(0, 16).replace('T', ' ')} UTC: ${detail}` })
    return { outcome: 'failed', detail }
  }
  if (read.rate22 === current.rate22 && current.rateDate?.slice(0, 10) === read.date) { await save({ problem: null }); return { outcome: 'unchanged', detail: `Still ${read.rate22}.` } }
  const decision = decideRate(current.rate22, read.rate22)
  if (!decision.apply) { await save({ heldRate22: read.rate22, heldReason: decision.reason, problem: null }); return { outcome: 'held', detail: decision.reason! } }
  const r = ratesFrom22(read.rate22)
  await save({ rate22: r.rate22, rate24: r.rate24, ...(current.own18 ? {} : { rate18: r.rate18 }), rateDate: `${read.date}T00:00:00.000Z`, session: read.session, heldRate22: null, heldReason: null, problem: null })
  return { outcome: 'applied', detail: `22kt ${r.rate22}, 18kt ${current.own18 ? current.rate18 : r.rate18}.` }
}
