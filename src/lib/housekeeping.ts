import type { Payload } from 'payload'
import { refresh } from '@/hooks/revalidate'
import { dayBegins } from './india'
import { clearLeftovers } from './leftovers'
import { deleteMarked } from './marks'
import { forgetCopies } from './pictures'
import { forgetOldLines } from './record'
import { clearAway } from './tidy'

/**
 * What the calendar changes although nobody has saved anything: the right to a photograph ends, a gold rate grows too
 * old, a holiday begins. A page that is seldom opened would show the old state to the next visitor, so every night all
 * pages are made new. Rights are looked at a week back, so that a night on which nothing ran does no harm.
 * What lies in the trash for a month goes for good, with what else nobody will miss, and so do lines of the record that are
 * older than the owner has set, and requests whose day has come. Last of all, storage is asked again to delete what it did
 * not delete before.
 */
export async function keepHouse(payload: Payload, now = new Date()) {
  const ended = (await payload.find({ collection: 'media', where: { or: ['rightsExpire', 'originalExpires'].map((day) => ({ and: [{ [day]: { less_than: dayBegins(now) } }, { [day]: { greater_than_equal: dayBegins(now, -7) } }] })) }, pagination: false, depth: 0 })).docs
  await refresh()
  await forgetCopies(payload, ended)
  await clearAway(payload, now)
  await forgetOldLines(payload, now)
  await deleteMarked(payload, now)
  return { rightsEnded: ended.length, filesLeft: await clearLeftovers(payload, now) }
}
