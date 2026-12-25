/** The day's gold rate for Kerala, read from the page the owner named, and the guard that decides whether to use it. */
export const GOLD_RATE_SOURCE = 'https://www.keralagold.com/kerala-gold-rate-per-gram.htm'
export type Rates = { rate24: number; rate22: number; rate18: number }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The clock in India, whatever clock the server keeps. */
const inIndia = (now: Date) => new Date(now.getTime() + 5.5 * 3600_000)
export const indiaDate = (now: Date) => inIndia(now).toISOString().slice(0, 10)
export const indiaHour = (now: Date) => inIndia(now).getUTCHours()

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
    const rate22 = Number(price.replace(/,/g, ''))
    const m = MONTHS.indexOf(month) + 1
    return m && rate22 >= 2000 && rate22 <= 100000 ? [{ rate22, date: `20${year}-${String(m).padStart(2, '0')}-${day.padStart(2, '0')}`, session: session ?? null }] : []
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

/** A move of more than 3% in one step is held for a person to confirm, in case the page was misread. */
export function decideRate(previous: number | null | undefined, next: number): { apply: boolean; reason?: string } {
  if (!(next >= 2000 && next <= 100000)) return { apply: false, reason: 'The rate read is not a plausible price for a gram of gold.' }
  if (!previous) return { apply: true }
  const change = Math.abs(next - previous) / previous
  return change > 0.03 ? { apply: false, reason: `The rate moved ${(change * 100).toFixed(1)}% in one step (from ${previous} to ${next}). Confirm it before prices change.` } : { apply: true }
}
