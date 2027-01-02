import type { Payload } from 'payload'
import { BOUTIQUES_IN_ORDER } from './contact'

/** What is filled in, on one line. Many people end a line of an address with a comma, and that one is not written twice. */
const line = (parts: (string | null | undefined)[], between = ', ') => parts.map((p) => p?.trim().replace(/,$/, '')).filter(Boolean).join(between)

/**
 * The foot of a mail from the site: the house, its boutiques and who answers complaints, as far as the admin knows them.
 * Whoever gets a mail sees where it comes from, and a sending service asks for it. What is empty is left out.
 */
export async function mailFoot(payload: Payload): Promise<string> {
  const [s, shops] = await Promise.all([
    payload.findGlobal({ slug: 'site-settings', depth: 0 }),
    payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: BOUTIQUES_IN_ORDER, limit: 10, depth: 0 }),
  ])
  const address = (b: (typeof shops.docs)[number]) => line([...b.streetAddress.split('\n'), b.locality, line([b.region, b.postalCode], ' ')])
  const who = s.complaints, complaints = line([who?.name, who?.title, who?.phone, who?.landline, who?.email])
  return line([s.name, ...shops.docs.map((b) => `${b.name}: ${address(b)}. Telephone ${b.phone}`), s.email && `Email: ${s.email}`, complaints && `Complaints: ${complaints}`], '\n')
}

type Mail = { to: string; subject: string; replyTo?: { name: string; address: string } } & ({ text: string; html?: never } | { html: string; text?: never })
const inHtml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
/** Every mail of the site goes out here, and so every one has that foot and comes in the name of the house as it stands in the admin. */
export async function sendMail(payload: Payload, { text, html, ...mail }: Mail): Promise<void> {
  const [foot, { name }] = await Promise.all([mailFoot(payload), payload.findGlobal({ slug: 'site-settings', depth: 0 })])
  await payload.sendEmail({ from: { name: `${name} website`, address: payload.email.defaultFromAddress }, ...mail, ...(html === undefined ? { text: `${text}\n\n${foot}` } : { html: `${html}<p>${foot.split('\n').map(inHtml).join('<br>')}</p>` }) })
}
