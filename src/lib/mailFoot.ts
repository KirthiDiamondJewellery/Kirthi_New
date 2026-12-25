import type { Payload } from 'payload'

/** What is filled in, on one line. Many people end a line of an address with a comma, and that one is not written twice. */
const line = (parts: (string | null | undefined)[], between = ', ') => parts.map((p) => p?.trim().replace(/,$/, '')).filter(Boolean).join(between)

/**
 * The foot of a mail from the site: the house, its boutiques and who answers complaints, as far as the admin knows them.
 * Whoever gets a mail sees where it comes from, and a sending service asks for it. What is empty is left out.
 */
export async function mailFoot(payload: Payload): Promise<string> {
  const [s, shops] = await Promise.all([
    payload.findGlobal({ slug: 'site-settings', depth: 0 }),
    payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: 'name', limit: 10, depth: 0 }),
  ])
  const address = (b: (typeof shops.docs)[number]) => line([...b.streetAddress.split('\n'), b.locality, line([b.region, b.postalCode], ' ')])
  const complaints = line([s.complaints?.name, s.complaints?.contact])
  return line([s.name, ...shops.docs.map((b) => `${b.name}: ${address(b)}. Telephone ${b.phone}`), s.email && `Email: ${s.email}`, complaints && `Complaints: ${complaints}`], '\n')
}
