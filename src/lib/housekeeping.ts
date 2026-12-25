import type { Payload } from 'payload'
import { refresh } from '@/hooks/revalidate'
import { dayBegins } from './india'
import { forgetCopies } from './pictures'
import { clearAway } from './tidy'

/**
 * What the calendar changes although nobody has saved anything: the right to a photograph ends, a gold rate grows too
 * old, a holiday begins. A page that is seldom opened would show the old state to the next visitor, so every night all
 * pages are made new. Rights are looked at a week back, so that a night on which nothing ran does no harm.
 * What lies in the trash for a month goes for good, with what else nobody will miss.
 */
export async function keepHouse(payload: Payload, now = new Date()) {
  const ended = (await payload.find({ collection: 'media', where: { and: [{ rightsExpire: { less_than: dayBegins(now) } }, { rightsExpire: { greater_than_equal: dayBegins(now, -7) } }] }, pagination: false, depth: 0 })).docs
  await refresh()
  await forgetCopies(payload, ended)
  await clearAway(payload, now)
  return { rightsEnded: ended.length }
}
