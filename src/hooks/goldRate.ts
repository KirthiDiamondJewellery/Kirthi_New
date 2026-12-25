import { APIError, type GlobalBeforeChangeHook } from 'payload'
import { far, plausible, ratesFrom22 } from '@/lib/goldRate'
import { indiaDate } from '@/lib/india'

/** Kept by the site itself. Whatever a form sends for these is what they were when the page was opened. */
const KEPT = ['readAt', 'session', 'problem', 'heldRate22', 'heldReason', 'heldDate', 'heldSession', 'warned']
const nothingHeld = { heldRate22: null, heldReason: null, heldDate: null, heldSession: null }
const refuse = (message: string) => { throw new APIError(message, 400, undefined, true) }
const rs = (n: number) => `Rs ${n.toLocaleString('en-IN')}`
const move = (last: number, next: number) => `${((Math.abs(next - last) / last) * 100).toFixed(1)}% ${next > last ? 'above' : 'below'}`

/**
 * One wrong figure here reprices every piece at once, so a figure typed by hand meets the same guard as one that was read:
 * it must be possible, and if it is far from the last one the person says that it is right.
 */
export const guardRate: GlobalBeforeChangeHook = ({ data, originalDoc, context }) => {
  const last = originalDoc ?? {}
  const now = new Date(), today = `${indiaDate(now)}T00:00:00.000Z`
  if (!context.internal) {
    for (const k of KEPT) data[k] = last[k] ?? null
    // The rate was read again while the page stood open, and the person did not touch it: the newer one stays.
    if (last.rate22 && data.seen22 !== last.rate22 && data.rate22 === data.seen22) Object.assign(data, { rate22: last.rate22, rateDate: last.rateDate, ...(data.own18 ? {} : { rate18: last.rate18 }) })

    if (data.applyHeld && last.heldRate22) Object.assign(data, { rate22: last.heldRate22, rateDate: last.heldDate ?? today, session: last.heldSession ?? null, ...nothingHeld })
    else if (data.rate22 && data.rate22 !== last.rate22) {
      if (!plausible(data.rate22)) refuse(`${rs(data.rate22)} cannot be the price of a gram of 22kt gold. Please check the figure.`)
      if (last.rate22 && far(last.rate22, data.rate22) && !data.sure) refuse(`${rs(data.rate22)} is ${move(last.rate22, data.rate22)} the last rate, ${rs(last.rate22)}. If it is right, tick “This rate is right” and save again.`)
      // A rate typed now is today's, unless the person gave it another day.
      if (!data.rateDate || String(data.rateDate).slice(0, 10) === String(last.rateDate ?? '').slice(0, 10)) data.rateDate = today
      Object.assign(data, { session: null, problem: null, ...nothingHeld })
    }
    if (data.rateDate && String(data.rateDate).slice(0, 10) > indiaDate(now)) refuse('The day this rate is for has not come yet. Please check the date.')
  }
  if (data.rate22) {
    const worked = ratesFrom22(data.rate22)
    data.rate24 = worked.rate24
    if (!data.own18 || !data.rate18) data.rate18 = worked.rate18
    else if (!context.internal && data.rate18 !== last.rate18 && far(worked.rate18, data.rate18) && !data.sure) refuse(`Your 18kt figure, ${rs(data.rate18)}, is ${move(worked.rate18, data.rate18)} the one worked out from the 22kt rate, ${rs(worked.rate18)}. If it is right, tick “This rate is right” and save again.`)
  }
  data.applyHeld = false
  data.sure = false
  data.seen22 = data.rate22 ?? null
  return data
}
