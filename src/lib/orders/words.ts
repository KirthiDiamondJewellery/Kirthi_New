/**
 * Amounts, times and days as they are written wherever somebody buys: on pages, in mails and in the admin. A time is always
 * the one in India, whatever clock the machine or the reader has. Nothing here needs the server, so the pages' own scripts
 * may use it.
 */
const INDIA = 'Asia/Kolkata'
const written = (at: Date, o: Intl.DateTimeFormatOptions) => at.toLocaleDateString('en-GB', { ...o, timeZone: INDIA })
const sameDay = (a: Date, b: Date) => written(a, {}) === written(b, {})

/** Whole paise as rupees: "₹2,46,100", and "₹1,199.50" when there are paise. */
export const money = (paise: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(paise / 100)

/** "14:35". */
export const hour = (at: Date) => at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: INDIA })
/** "8 January 2027". */
export const day = (at: Date) => written(at, { day: 'numeric', month: 'long', year: 'numeric' })
/** "28 December", for a day that is near. */
export const shortDay = (at: Date) => written(at, { day: 'numeric', month: 'long' })
/** "Monday, 28 December". */
export const weekday = (at: Date) => `${written(at, { weekday: 'long' })}, ${shortDay(at)}`
/** "14:50 on 25 December": for pages that are kept, and for times that have passed. */
export const moment = (at: Date) => `${hour(at)} on ${shortDay(at)}`
/** "14:35" while it is still this day, otherwise with its day: "09:10 on 26 December". */
export const near = (at: Date, now: Date) => (sameDay(at, now) ? hour(at) : moment(at))
/** "14:35 today, India time", or "14:35 on 25 December, India time". Without `now` it never says "today". */
export const clock = (at: Date, now?: Date) => `${now && sameDay(at, now) ? `${hour(at)} today` : moment(at)}, India time`

/** "an…@example.com": enough for the one it belongs to, not for anybody else. */
export const masked = (email: string) => { const [name, ...host] = email.trim().split('@'); return `${name.slice(0, name.length > 2 ? 2 : 1)}…${host.length ? `@${host.join('@')}` : ''}` }
