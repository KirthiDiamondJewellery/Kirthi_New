import { timingSafeEqual } from 'node:crypto'
import { type Endpoint, getPayload, type Payload, type Where } from 'payload'
import { markAsLive } from './liveDatabase'

const MINUTE = 60_000, HOUR = 60 * MINUTE
export const ago = (ms: number) => new Date(Date.now() - ms).toISOString()

/** The host starts timed work and proves itself with a secret. While no secret is set there is no timed call. */
export function isTimedCall(headers: Headers): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(headers.get('authorization') ?? ''), want = Buffer.from(`Bearer ${secret}`)
  return given.length === want.length && timingSafeEqual(given, want)
}

/** The timed calls of vercel.json, and the hours after which one of them has been missing too long. The gold rate is read from morning to evening, so its longest pause is a night. */
const CALLS = { plans: 1, 'gold rate': 26, night: 26 }
type Call = keyof typeof CALLS
const keyOf = (call: string) => `timed call: ${call}`
/** Written down once the work has gone through: a call that breaks off is as good as none. That the day's rate could not be read is another matter, and the admin says it beside the rate. */
const done = (payload: Payload, call: Call) => payload.kv.set(keyOf(call), { at: ago(0) })

/** An address that the host alone may call. */
export const timedRoute = (call: Call, work: (payload: Payload) => Promise<Response>) => async (request: Request) => {
  if (!isTimedCall(request.headers)) return new Response('Not allowed.', { status: 401 })
  // The configuration uses this file itself, so it is asked for only here.
  const payload = await getPayload({ config: (await import('@payload-config')).default }), answer = await work(payload)
  await done(payload, call)
  return answer
}

/** Jobs that were begun and never ended. The host ends every call after five minutes, so after a quarter of an hour nobody is at work on them any more. */
export const cutOff = (since = 15 * MINUTE): Where => ({ and: [{ processing: { equals: true } }, { completedAt: { exists: false } }, { hasError: { not_equals: true } }, { updatedAt: { less_than: ago(since) } }] })
/** The queue takes such a job for one that is being done, and would leave it for ever. It is begun anew, and given up when it was cut off for the fifth time. */
async function takeUpAgain(payload: Payload) {
  for (const job of (await payload.find({ collection: 'payload-jobs', where: cutOff(), limit: 50, depth: 0 })).docs) {
    const totalTried = (job.totalTried ?? 0) + 1
    // A try that failed by itself has left a line in the job's log, and has its own limit.
    const givenUp = totalTried - (job.log?.length ?? 0) >= 5 ? { hasError: true, error: { message: 'This was cut off in the middle five times.' } } : {}
    // Two calls may come at the same moment. Only one of them finds the job as it was.
    await payload.db.updateOne({ collection: 'payload-jobs', options: { atomic: true }, where: { and: [{ id: { equals: job.id } }, { updatedAt: { equals: job.updatedAt } }] }, data: { processing: false, totalTried, updatedAt: ago(0), ...givenUp } })
  }
}

/** The queue has an address of its own, which the host calls every ten minutes: for plans that are due and for mails that are tried again. */
export const queueRoute = (e: Endpoint): Endpoint => (e.path !== '/run' ? e : { ...e, handler: async (req) => {
  if (!isTimedCall(req.headers)) return e.handler(req)
  if (process.env.VERCEL_ENV === 'production') await markAsLive(req.payload.db.pool)
  await takeUpAgain(req.payload)
  const answer = await e.handler(req)
  if (answer.status < 500) await done(req.payload, 'plans')
  return answer
} })

/** Whether the host has stopped its calls, or something waits although its time has long passed. */
export async function timedCallsLate(payload: Payload): Promise<boolean> {
  const notes = (await payload.db.find<{ key: string; data: { at: string } }>({ collection: 'payload-kv', where: { key: { in: Object.keys(CALLS).map(keyOf) } }, pagination: false })).docs
  const last = Object.fromEntries(notes.map((n) => [n.key, n.data.at]))
  // On a site where a call has never come, the pause is counted from the day its tables were made: that is the first deployment.
  const isNew = Object.keys(CALLS).some((c) => !last[keyOf(c)]) && (await payload.count({ collection: 'payload-migrations', where: { createdAt: { less_than: ago(26 * HOUR) } } })).totalDocs === 0
  if (Object.entries(CALLS).some(([call, hours]) => (last[keyOf(call)] ? last[keyOf(call)] < ago(hours * HOUR) : !isNew))) return true
  const waits: Where = { and: [{ waitUntil: { less_than: ago(HOUR) } }, { processing: { not_equals: true } }, { completedAt: { exists: false } }, { hasError: { not_equals: true } }] }
  return (await payload.count({ collection: 'payload-jobs', where: { or: [waits, cutOff(HOUR)] } })).totalDocs > 0
}
