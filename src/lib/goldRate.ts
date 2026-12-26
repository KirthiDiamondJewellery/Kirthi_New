import { dayInWords, indiaDate, indiaHour } from './india'

/** The day's gold rate for Kerala, read from the page the owner named, and the guard that decides whether to use it. */
export const GOLD_RATE_SOURCE = 'https://www.keralagold.com/kerala-gold-rate-per-gram.htm'
export type Rates = { rate24: number; rate22: number; rate18: number }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Not the 31st of February, nor a month nobody has heard of. */
const isDay = (date: string) => !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date)

/** No gram of 22-carat gold costs less or more than this: outside it a page was misread, or a finger slipped. */
export const plausible = (rate: number) => rate >= 2000 && rate <= 100000
/** A move of more than 3% in one step is not used until a person has said that it is right. */
export const far = (last: number, next: number) => Math.abs(next - last) / last > 0.03

export type Reading = { rate22: number; date: string; session: string | null }

/**
 * Every reading in the page's table, in its order. When the rate is set more than once in a day the page names each
 * reading ("Morning", "Afternoon", "Evening"); on most days there is one, and it stands beside its date without a word.
 * Anything outside a plausible price for a gram of 22-carat gold means the page was misread, and is left out.
 */
export function readingsIn(html: string): Reading[] {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ')
  const row = /(\d{1,2})-([A-Z][a-z]{2})-(\d{2})\s+(?:(?:Today|Yesterday)\s*»?\s*)?(?:\(([A-Z][a-z]+)\)\s*)?(?:Rs\.?\s*)?([\d,]{4,7})(?![\d,])/g
  return [...text.matchAll(row)].flatMap(([, day, month, year, session, price]) => {
    const rate22 = Number(price.replace(/,/g, '')), date = `20${year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`
    return isDay(date) && plausible(rate22) ? [{ rate22, date, session: session ?? null }] : []
  })
}

/** Today's rate: the last reading given for today. If today has no row there is none, and yesterday's is never passed off as today's. */
export function readKeralaGold(html: string, now = new Date()): Reading | null {
  return readingsIn(html).filter((r) => r.date === indiaDate(now)).at(-1) ?? null
}

/** 24-carat is pure; 22-carat is 916 parts in 1000, 18-carat 750. Rounded to the nearest five rupees, as rates are quoted. */
export function ratesFrom22(rate22: number): Rates {
  const pure = rate22 / 0.916
  const five = (n: number) => Math.round(n / 5) * 5
  return { rate24: five(pure), rate22, rate18: five(pure * 0.75) }
}

/** Whether a reading may be used by itself, or waits for a person in case the page was misread. */
export function decideRate(previous: number | null | undefined, next: number): { apply: boolean; reason?: string } {
  if (!plausible(next)) return { apply: false, reason: 'The rate read is not a plausible price for a gram of gold.' }
  if (!previous || !far(previous, next)) return { apply: true }
  return { apply: false, reason: `The rate moved ${((Math.abs(next - previous) / previous) * 100).toFixed(1)}% in one step, from ${rs(previous)} to ${rs(next)}. Prices stay as they are until you say that it is right.` }
}

/** What is stored about the rate, as far as it matters here. */
export type StoredRate = {
  rate22?: number | null; rate18?: number | null; rate24?: number | null; rateDate?: string | null; keepDays?: number | null; automatic?: boolean | null
  heldRate22?: number | null; heldDate?: string | null; problem?: string | null; own18?: boolean | null; own18For?: number | null
}
/** How many days a rate goes on making prices when no newer one is read, unless the house sets another number. */
export const KEEP_DAYS = 3
const DAY = 86400_000

/** How old the rate is, in days, by the calendar in India. */
export const rateAge = (rate: StoredRate, now = new Date()) => (rate.rateDate ? Math.round((Date.parse(indiaDate(now)) - Date.parse(rate.rateDate.slice(0, 10))) / DAY) : null)

/** The rates a price may be worked out from today. None when there is no rate yet, or when the last one is older than the house allows. */
export function ratesToday(rate: StoredRate, now = new Date()): Rates | null {
  const age = rateAge(rate, now)
  if (!rate.rate22 || age === null || age > (rate.keepDays ?? KEEP_DAYS)) return null
  return { rate24: rate.rate24 ?? 0, rate22: rate.rate22, rate18: rate.rate18 ?? 0 }
}

const rs = (n: number) => `Rs ${n.toLocaleString('en-IN')}`
/** 25 December, and with its year when that is not this one: a day of last year is a slip that has to be seen. */
export const dayName = (date: string, now: Date) => dayInWords(date).replace(` ${indiaDate(now).slice(0, 4)}`, '')

/**
 * What the house should know about the rate as it stands, if anything. The dashboard shows it for as long as it is true,
 * and it is sent once for each key: once for a held reading, once a day while readings are missing, once when prices go.
 */
export function warningAbout(rate: StoredRate, now = new Date()): { key: string; title: string; text: string } | null {
  const age = rateAge(rate, now)
  if (!rate.rate22 || !rate.rateDate || age === null) return null
  const day = (date: string) => dayName(date, now)
  const keep = rate.keepDays ?? KEEP_DAYS, last = `${day(rate.rateDate)}, ${rs(rate.rate22)}`, today = indiaDate(now)
  const until = day(new Date(Date.parse(rate.rateDate.slice(0, 10)) + keep * DAY).toISOString())
  const change = rate.heldRate22 ? `The rate read${rate.heldDate ? ` for ${day(rate.heldDate)}` : ''} is ${rs(rate.heldRate22)} for a gram of 22kt gold, ${((Math.abs(rate.heldRate22 - rate.rate22) / rate.rate22) * 100).toFixed(1)}% ${rate.heldRate22 > rate.rate22 ? 'above' : 'below'} the last one, ${rs(rate.rate22)}.` : ''
  if (age > keep) {
    // A reading that has waited longer than a rate may be used makes no price any more, so nobody is asked to say yes to it.
    const helps = rate.heldRate22 && (rateAge({ rateDate: rate.heldDate }, now) ?? 0) <= keep
    return { key: `stopped ${rate.rateDate.slice(0, 10)}`, title: 'Prices are not shown on the site', text: `The last gold rate is for ${last}. Pieces priced by the gold rate show “Price on request” until there is a newer one. ${helps ? `${change} Say that it is right, or type today's rate.` : `Type today's rate to show them again.${rate.problem ? ` Why the last reading failed: ${rate.problem}` : ''}`}` }
  }
  if (rate.heldRate22) return { key: `held ${rate.heldRate22}`, title: 'A reading is waiting for you', text: `${change} Prices stay at ${rs(rate.rate22)} until you say that the new rate is right, or type the right one. Without either, prices that follow the gold rate are not shown after ${until}.` }
  if (rate.automatic === false && age === keep) return { key: `last ${today}`, title: 'Today is the last day for this rate', text: `You keep the gold rate by hand. The last one is for ${last}. Type today's rate, also if it has not changed, or from tomorrow the pieces priced by it show “Price on request”.` }
  // The day's rate comes out during the morning. By three in the afternoon it should have been read.
  if (rate.automatic !== false && (age >= 2 || (age === 1 && indiaHour(now) >= 15))) return { key: `missing ${today}`, title: 'The rate of the day could not be read', text: `Prices are still worked out from the rate for ${last}. Without a new one, prices that follow the gold rate are not shown after ${until}. You can type today's rate yourself, also if it has not changed.${rate.problem ? ` What went wrong: ${rate.problem}` : ''}` }
  if (rate.own18 && rate.rate18 && rate.own18For && far(rate.own18For, rate.rate22)) return { key: `own18 ${rate.own18For}`, title: 'Your own 18kt figure has grown old', text: `Your own 18kt figure, ${rs(rate.rate18)}, was entered when 22kt was ${rs(rate.own18For)} a gram. 22kt is ${rs(rate.rate22)} now, from which 18kt works out at ${rs(ratesFrom22(rate.rate22).rate18)}. Pieces in 18kt gold are still priced with your figure. Type a new one, or untick “Use my own 18kt figure”. If it is still right, tick “My 18kt figure is right” and save.` }
  return null
}
