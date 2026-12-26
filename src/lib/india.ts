/** The clock in India, whatever clock the server keeps. */
const inIndia = (now: Date) => new Date(now.getTime() + 5.5 * 3600_000)
/** The day in India, as 2026-12-25. */
export const indiaDate = (now: Date) => inIndia(now).toISOString().slice(0, 10)
export const indiaHour = (now: Date) => inIndia(now).getUTCHours()
/** The moment a day begins in India, this one or one some days away. */
export const dayBegins = (now: Date, days = 0) => new Date(Date.parse(`${indiaDate(now)}T00:00:00+05:30`) + days * 24 * 3600_000).toISOString()
/** A day, given as 2026-12-25, as the database keeps it: its noon in India. So it stays that day wherever it is read. */
export const noonOf = (day: string) => new Date(`${day}T12:00:00+05:30`).toISOString()
/** A date for reading, as 25 December 2026, whether somebody typed it or the site wrote it down. */
export const dayInWords = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
/** The same with the time of day: 25 December 2026 at 10:42 am. */
export const momentInWords = (iso: string, month: 'long' | 'short' = 'long') => `${new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month, year: 'numeric', timeZone: 'Asia/Kolkata' })} at ${new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })}`
