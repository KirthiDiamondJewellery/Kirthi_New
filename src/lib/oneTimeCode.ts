import { createHmac, timingSafeEqual } from 'node:crypto'

/** The codes that an authenticator app on a phone shows: a new one every half minute, worked out from a key and the clock (RFC 4226, 6238). */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
/** A key as apps take it, in letters and figures that cannot be mistaken for one another (RFC 4648). */
export const inLetters = (key: Uint8Array) =>
  ([...key].map((byte) => byte.toString(2).padStart(8, '0')).join('').match(/.{1,5}/g) ?? []).map((five) => LETTERS[parseInt(five.padEnd(5, '0'), 2)]).join('')

/** Six figures and SHA-1: some apps know nothing else, and say nothing when they are asked for more. */
export function codeAt(key: Uint8Array, count: number, figures = 6): string {
  const at = Buffer.alloc(8)
  at.writeBigUInt64BE(BigInt(count))
  const sum = createHmac('sha1', key).update(at).digest()
  return String((sum.readUInt32BE(sum[19] & 15) & 0x7fffffff) % 10 ** figures).padStart(figures, '0')
}
export const halfMinute = (now = Date.now()) => Math.floor(now / 30_000)

const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y) }
/**
 * The half minute a code belongs to, or null when it is wrong. The one before and the one after count too, because the clock
 * of a phone may be a little out. Not later than the last code that counted means used, or seen by somebody and kept.
 */
export function whenOf(key: Uint8Array, code: string, last: number, now = Date.now()): number | null {
  const at = halfMinute(now)
  return [at - 1, at, at + 1].find((n) => n > last && same(codeAt(key, n), code)) ?? null
}

/** What stands in the picture that an app scans. On the phone itself the link opens the app. */
export const appLink = (site: string, account: string, key: Uint8Array) =>
  `otpauth://totp/${encodeURIComponent(site)}:${encodeURIComponent(account)}?secret=${inLetters(key)}&issuer=${encodeURIComponent(site)}`
