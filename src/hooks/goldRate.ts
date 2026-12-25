import { APIError, type GlobalBeforeChangeHook } from 'payload'
import { far, plausible, ratesFrom22 } from '@/lib/goldRate'
import { indiaDate } from '@/lib/india'

/** Kept by the site itself. Whatever a form sends for these is what they were when the page was opened. */
const KEPT = ['readAt', 'session', 'problem', 'heldRate22', 'heldReason', 'heldDate', 'heldSession', 'warned', 'overruled', 'own18For']
/** What a person can set besides the rate itself. */
const SETTINGS = ['automatic', 'own18', 'rate18', 'keepDays', 'warnTo']
const nothingHeld = { heldRate22: null, heldReason: null, heldDate: null, heldSession: null }
const refuse = (message: string) => { throw new APIError(message, 400, undefined, true) }
const rs = (n: number) => `Rs ${n.toLocaleString('en-IN')}`
const move = (last: number, next: number) => `${((Math.abs(next - last) / last) * 100).toFixed(1)}% ${next > last ? 'above' : 'below'}`
const dayOf = (date: unknown) => String(date ?? '').slice(0, 10)

/**
 * What the source had said when a person entered something else: this figure, for this day, is not used by itself any
 * more. Someone who types twice still answers the same reading. See refreshGoldRate, which remembers it in this form.
 */
export const answered = (day: unknown, rate22: unknown) => `${dayOf(day)} ${rate22}`
const answeredBy = (last: Record<string, unknown>) =>
  last.heldRate22 ? answered(last.heldDate, last.heldRate22) : last.overruled && dayOf(last.overruled) === dayOf(last.rateDate) ? last.overruled : answered(last.rateDate, last.rate22)

/**
 * One wrong figure here reprices every piece at once, so a figure typed by hand meets the same guard as one that was read:
 * it must be possible, and if it is far from the last one the person says that it is right.
 */
export const guardRate: GlobalBeforeChangeHook = ({ data, originalDoc, context }) => {
  const last = originalDoc ?? {}
  const now = new Date(), today = `${indiaDate(now)}T00:00:00.000Z`
  const byHand = !context.internal, seen = data.heldRate22, taken = byHand && data.applyHeld && (seen || last.heldRate22)
  if (byHand) {
    for (const k of KEPT) data[k] = last[k] ?? null
    // The rate was read again while the page stood open, and the person did not touch it: the newer one stays.
    if (last.rate22 && data.seen22 !== last.rate22 && data.rate22 === data.seen22) Object.assign(data, { rate22: last.rate22, rateDate: last.rateDate, ...(data.own18 ? {} : { rate18: last.rate18 }) })

    if (taken) {
      // The yes was for the figure on the screen, not for one that was read since.
      if (seen && seen !== last.heldRate22) refuse(last.heldRate22 ? `While this page was open, another rate was read: ${rs(last.heldRate22)} instead of ${rs(seen)}. Load the page again and look at it first.` : `The reading of ${rs(seen)} is no longer waiting: the source has given another figure since. Load the page again.`)
      Object.assign(data, { rate22: last.heldRate22, rateDate: last.heldDate ?? today, session: last.heldSession ?? null, overruled: null, ...nothingHeld })
    } else if (data.rate22 && data.rate22 !== last.rate22) {
      if (!plausible(data.rate22)) refuse(`${rs(data.rate22)} cannot be the price of a gram of 22kt gold. Please check the figure.`)
      if (last.rate22 && far(last.rate22, data.rate22) && !data.sure) refuse(`${rs(data.rate22)} is ${move(last.rate22, data.rate22)} the last rate, ${rs(last.rate22)}. If it is right, tick “This rate is right” and save again.`)
      // A rate typed now is today's, unless the person gave it another day.
      if (!data.rateDate || dayOf(data.rateDate) === dayOf(last.rateDate)) data.rateDate = today
      Object.assign(data, { session: null, problem: null, overruled: last.rate22 ? answeredBy(last) : null, ...nothingHeld })
    } else if (last.rate22 && data.rate22 && dayOf(data.rateDate) === dayOf(last.rateDate) && SETTINGS.every((k) => (data[k] ?? null) === (last[k] ?? null))) {
      // Saved with nothing changed: the same figure was typed again, because gold costs today what it cost before.
      Object.assign(data, { rateDate: today, session: null, problem: null, ...(last.heldRate22 ? { overruled: answeredBy(last) } : {}), ...nothingHeld })
    }
    // Without a figure or its day no price can be made, and the next reading would have nothing to be measured against.
    if (last.rate22 && !data.rate22) refuse('The 22kt rate is missing. Without it, every price that follows the gold rate would leave the site. Type the rate for a gram and save again.')
    if (last.rate22 && !data.rateDate) refuse('The day this rate is for is missing. Without it, every price that follows the gold rate would leave the site. Enter the day and save again.')
    if (data.rateDate && dayOf(data.rateDate) > indiaDate(now)) refuse('The day this rate is for has not come yet. Please check the date.')
  }
  if (data.rate22) {
    const worked = ratesFrom22(data.rate22)
    data.rate24 = worked.rate24
    // A figure of the house's own stays as it was entered, so the site remembers what 22kt cost then, and says when it has grown old.
    if (!data.own18) Object.assign(data, { rate18: worked.rate18, own18For: null })
    else if (!data.rate18) Object.assign(data, { rate18: worked.rate18, own18For: data.rate22 })
    else if (byHand) {
      const entered = !last.own18 || data.rate18 !== last.rate18, old = !entered && (!last.own18For || far(last.own18For, data.rate22))
      // Whoever takes over a held reading does not have the box to confirm this on the screen. The first screen asks afterwards.
      if (!data.sure && !taken && (entered || old) && far(worked.rate18, data.rate18)) refuse(`Your 18kt figure, ${rs(data.rate18)}, is ${move(worked.rate18, data.rate18)} the one worked out from the 22kt rate, ${rs(worked.rate18)}.${old && last.own18For ? ` It was entered when 22kt was ${rs(last.own18For)}.` : ''} If it is right, tick “This rate is right” and save again.`)
      if (entered || data.sure) data.own18For = data.rate22
    }
  }
  data.applyHeld = false
  data.sure = false
  data.seen22 = data.rate22 ?? null
  return data
}
