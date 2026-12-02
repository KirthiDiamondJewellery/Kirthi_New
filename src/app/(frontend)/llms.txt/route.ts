import { boutiques, cms, facts, navigation, publishedArticles, publishedPieces, settings, SITE_URL } from '@/lib/cms'
import { oneLine as o } from '@/lib/text'

export const revalidate = 300

/**
 * A plain-text summary of the house for AI assistants: who it is, the facts it states, where it is,
 * and every page with one line on what it holds. Built from the same fields as the pages themselves,
 * so it cannot say anything the site does not.
 */
export async function GET() {
  const p = await cms()
  const [s, f, nav, shops, articles, pieces] = await Promise.all([settings(), facts(), navigation(), boutiques(), publishedArticles(), publishedPieces()])
  const pages = (await p.find({ collection: 'pages', where: { _status: { equals: 'published' } }, limit: 200, depth: 0 })).docs
  const policies = (await p.find({ collection: 'policies', where: { _status: { equals: 'published' } }, limit: 50, depth: 0 })).docs
  const faqs = (await p.find({ collection: 'faqs', where: { _status: { equals: 'published' } }, limit: 200, depth: 0, sort: 'sortOrder' })).docs
  const u = (path: string) => SITE_URL + path
  const L: string[] = [`# ${s.name}`, '']
  if (s.defaultDescription) L.push(`> ${s.defaultDescription}`, '')

  const factLines = [
    f.foundedYear ? `- Established: ${f.foundedYear}` : null,
    f.familyTradeYear ? `- Family in the diamond trade since: ${f.familyTradeYear}` : null,
    ...(f.leadTimes ?? []).map((l) => `- Lead time, ${l.item.toLowerCase()}: ${l.duration}${l.condition ? `, ${l.condition}` : ''}`),
    f.pricingBasis ? `- How a piece is priced: ${f.pricingBasis}` : null,
    f.certification ? `- Certification: ${f.certification}` : null,
    f.hallmark ? `- Hallmark: ${f.hallmark}` : null,
  ].filter(Boolean) as string[]
  if (factLines.length) L.push('## Facts', ...factLines, '')

  if (shops.length) {
    L.push('## Boutiques')
    for (const b of shops) {
      const hours = (b.hours ?? []).map((h) => `${h.days.join(', ')} ${h.opens} to ${h.closes}`).join('; ')
      L.push(`- [${o(b.name)}](${u('/' + b.slug)}): ${o(b.streetAddress)}, ${o(b.locality)}${b.postalCode ? ' ' + b.postalCode : ''}. Phone ${b.phone}.${hours ? ` Open ${hours}.` : ''}`)
    }
    L.push('')
  }

  L.push('## Pages', `- [Home](${SITE_URL})`, `- [The Boutique](${u('/shop')}): pieces to buy or enquire about`, `- [The Journal](${u('/journal')}): articles on diamonds and craft`, `- [Request a consultation](${u('/contact')}): the form that reaches the boutiques`)
  for (const d of pages) L.push(`- [${o(d.title)}](${u('/' + d.slug)})${d.introduction ? `: ${o(d.introduction)}` : ''}`)
  for (const d of policies) L.push(`- [${o(d.title)}](${u('/' + d.slug)})${d.summary ? `: ${o(d.summary)}` : ''}`)
  L.push('')

  if (articles.length) L.push('## The Journal', ...articles.map((a) => `- [${o(a.title)}](${u('/journal/' + a.slug)}): ${o(a.directAnswer)}`), '')
  if (pieces.length) L.push('## Pieces', ...pieces.map((x) => `- [${o(x.name)}](${u('/shop/' + x.slug)})${x.shortDescription ? `: ${o(x.shortDescription)}` : ''}`), '')
  if (faqs.length) L.push('## Questions and answers', ...faqs.flatMap((q) => [`### ${o(q.question)}`, o(q.answer), '']))
  L.push('## Contact', `- To request a consultation: ${nav.primaryActionLabel ?? 'Request a consultation'} on any page`, ...(s.email ? [`- Email: ${s.email}`] : []), ...(s.whatsapp ? [`- WhatsApp: ${s.whatsapp}`] : []), '')
  return new Response(L.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } })
}
