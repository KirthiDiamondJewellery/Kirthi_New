import config from '@payload-config'
import { getPayload, type Payload } from 'payload'

export type Health = { ok: boolean; database: 'ok' | 'down'; timed: 'ok' | 'late' }
const HOUR = 3600_000
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
let last: { at: number; answer: Promise<Health> } | null = null

/**
 * Whether the site can do its work: the database answers, and the host still makes its timed calls. Those read the gold
 * rate every day; when they stop, prices grow old and planned publications do not happen, and nobody would notice.
 */
async function look(): Promise<Health> {
  try {
    const late = await Promise.race([
      getPayload({ config }).then(timedCallsStopped),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('No answer')), 4000).unref()),
    ])
    return { ok: !late, database: 'ok', timed: late ? 'late' : 'ok' }
  } catch {
    return { ok: false, database: 'down', timed: 'ok' }
  }
}

async function timedCallsStopped(payload: Payload): Promise<boolean> {
  const rate = await payload.findGlobal({ slug: 'gold-rate', depth: 0 })
  if (rate.automatic !== false) {
    // On a site where no call has ever come, the pause is counted from the day its tables were made: that is the first deployment.
    const since = rate.readAt ?? (await payload.find({ collection: 'payload-migrations', sort: 'createdAt', limit: 1, depth: 0 })).docs[0]?.createdAt
    // The calls come from morning to evening, so the longest pause is a night.
    if (since && since < ago(26 * HOUR)) return true
  }
  // Something that was planned, or is to be tried again, waits although its time has passed. The calls come every ten minutes.
  const waiting = await payload.count({ collection: 'payload-jobs', where: { and: [{ waitUntil: { less_than: ago(HOUR) } }, { processing: { not_equals: true } }, { completedAt: { exists: false } }, { hasError: { not_equals: true } }] } })
  return waiting.totalDocs > 0
}

/** Asked by a service outside every few minutes, and by anybody else. The database is troubled at most once in ten seconds. */
export function health(): Promise<Health> {
  if (!last || Date.now() - last.at > 10_000) last = { at: Date.now(), answer: look() }
  return last.answer
}
/** For tests. */
export const forget = () => { last = null }
