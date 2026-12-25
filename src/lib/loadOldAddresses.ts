import type { Payload } from 'payload'
import { OLD_ADDRESSES } from '@/data/oldAddresses'
import { addressesNow } from './addresses'
import { normalisePath } from './redirects'

/**
 * Puts the old addresses under Redirects. One that is there already is left as somebody in the house has made it, and a
 * page that exists keeps its address. Each rests until the page it leads to is published.
 */
export async function loadOldAddresses(payload: Payload): Promise<{ added: string[]; kept: string[] }> {
  const there = new Set((await payload.find({ collection: 'redirects', limit: 0, pagination: false, depth: 0, select: { from: true } })).docs.map((r) => normalisePath(r.from)))
  const live = await addressesNow(payload)
  const added: string[] = [], kept: string[] = []
  for (const [from, to] of OLD_ADDRESSES) {
    if (there.has(from) || live.has(from)) { kept.push(from); continue }
    await payload.create({ collection: 'redirects', data: { from, to, permanent: true, note: 'An address of the site before this one.' }, context: { skipChecks: true } })
    added.push(from)
  }
  return { added, kept }
}
