/** The day's gold rate for Kerala, read from the page the owner named, and the guard that decides whether to use it. */
export const GOLD_RATE_SOURCE = 'https://www.keralagold.com/kerala-gold-rate-per-gram.htm'
export type Rates = { rate24: number; rate22: number; rate18: number }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The date in India, whatever clock the server keeps. */
const indiaDate = (now: Date) => new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10)

/**
 * Finds today's 22-carat rate per gram in the page. The page lists several readings a day (morning, afternoon,
 * evening); the last one for today is the current rate. If today has no row, or the page is not what was
 * expected, nothing is returned: yesterday's rate is never passed off as today's.
 */
export function readKeralaGold(html: string, now = new Date()): { rate22: number; date: string; session: string } | null {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ')
  const today = indiaDate(now)
  const [y, m, d] = today.split('-').map(Number)
  const label = `${d}-${MONTHS[m - 1]}-${String(y).slice(2)}`
  let found: { rate22: number; date: string; session: string } | null = null
  const row = /(\d{1,2}-[A-Z][a-z]{2}-\d{2})\s+(?:Today|Yesterday)?\s*»?\s*\((Morning|Afternoon|Evening)\)\s*(?:Rs\.?\s*)?([\d,]{4,7})/g
  for (const match of text.matchAll(row)) {
    const rate = Number(match[3].replace(/,/g, ''))
    // A gram of 22-carat gold outside this range means the page was misread.
    if (match[1] === label && rate >= 2000 && rate <= 100000) found = { rate22: rate, date: today, session: match[2] }
  }
  return found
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
