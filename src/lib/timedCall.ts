import { timingSafeEqual } from 'node:crypto'

/** The host starts timed work and proves itself with a secret. While no secret is set there is no timed call. */
export function isTimedCall(headers: Headers): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(headers.get('authorization') ?? ''), want = Buffer.from(`Bearer ${secret}`)
  return given.length === want.length && timingSafeEqual(given, want)
}
