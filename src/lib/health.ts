import config from '@payload-config'
import { getPayload } from 'payload'

export type Health = { ok: boolean; database: 'ok' | 'down'; timed: 'ok' | 'late' }
const HOUR = 3600_000
let last: { at: number; answer: Promise<Health> } | null = null

/**
 * Whether the site can do its work: the database answers, and the host still makes its timed calls. Those read the gold
 * rate every day; when they stop, prices grow old and planned publications do not happen, and nobody would notice.
 */
async function look(): Promise<Health> {
  try {
    const rate = await Promise.race([
      getPayload({ config }).then((payload) => payload.findGlobal({ slug: 'gold-rate', depth: 0 })),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('No answer')), 4000).unref()),
    ])
    // The calls come from morning to evening, so the longest pause is a night.
    const late = rate.automatic !== false && rate.readAt && Date.now() - Date.parse(rate.readAt) > 26 * HOUR
    return { ok: !late, database: 'ok', timed: late ? 'late' : 'ok' }
  } catch {
    return { ok: false, database: 'down', timed: 'ok' }
  }
}

/** Asked by a service outside every few minutes, and by anybody else. The database is troubled at most once in ten seconds. */
export function health(): Promise<Health> {
  if (!last || Date.now() - last.at > 10_000) last = { at: Date.now(), answer: look() }
  return last.answer
}
/** For tests. */
export const forget = () => { last = null }
