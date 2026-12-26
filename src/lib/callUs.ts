import type { Payload } from 'payload'
import { BOUTIQUES_IN_ORDER } from './contact'

const inWords = (numbers: { place: string; phone: string }[]) => numbers.map((n) => `${n.place} ${n.phone}`).join(' or ')
let numbers: string | undefined
/** Whether they were read since this copy of the site began. */
export const numbersKnown = () => numbers !== undefined
/**
 * “Please call Kochi +91 … or Calicut +91 ….”, a whole sentence, for when something cannot be taken. Often the database is
 * what failed, so the numbers are kept from the last time they were read, and until then they are those the site was built
 * with. A visitor does not wait long for newer ones.
 */
export async function numbersToCall(payload?: Payload): Promise<string> {
  try {
    const shops = payload && (await Promise.race([
      payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: BOUTIQUES_IN_ORDER, limit: 5, depth: 0 }),
      new Promise<never>((_, reject) => { setTimeout(reject, 3000).unref() }),
    ])).docs
    if (shops?.length) numbers = inWords(shops.map((b) => ({ place: b.locality, phone: b.phone })))
  } catch {}
  return `Please call ${numbers || inWords(JSON.parse(process.env.HOUSE_NUMBERS || '[]')) || 'the boutique'}.`
}
