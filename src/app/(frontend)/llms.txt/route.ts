import { boutiques, cms, facts, frame, journalTitle, kinds, navigation, publishedArticles, publishedPieces, seller, settings, shopTitle, SITE_URL } from '@/lib/cms'
import { longDay, specialDays, specialTimes, weekInWords } from '@/lib/hours'
import { listings } from '@/lib/kinds'
import { madePages } from '@/lib/selling'
import { isFrame } from '@/lib/slug'
import { commissionGist, inOrder, pageGist, storyGist } from '@/lib/stories'
import { addressLine, collectionGist, oneLine as o } from '@/lib/text'

export const revalidate = 300

/**
 * A plain-text summary of the house for AI assistants: who it is, the facts it states, where it is,
 * and every page with one line on what it holds. Built from the same fields as the pages themselves.
 * The year the family began, the sentence about the house and the statement on the hallmark stand here, on no page by themselves.
 */
export async function GET() {
  const p = await cms()
  // A page hidden from search engines is left out here too.
  const open = (d: { seo?: { noindex?: boolean | null } }) => !d.seo?.noindex
  const live = { _status: { equals: 'published' } } as const
  const [s, f, nav, shops, allArticles, allPieces, shop, journal, contact, shopName, journalName, site] = await Promise.all([settings(), facts(), navigation(), boutiques(), publishedArticles(), publishedPieces(), frame('shop'), frame('journal'), frame('contact'), shopTitle(), journalTitle(), seller()])
  const articles = allArticles.filter(open), pieces = allPieces.filter(open), made = madePages(site.house, site.s)
  const pages = (await p.find({ collection: 'pages', where: live, limit: 200, depth: 0 })).docs.filter((d) => open(d) && !isFrame(d.slug))
  const policies = (await p.find({ collection: 'policies', where: live, limit: 50, depth: 0 })).docs.filter(open)
  const collections = (await p.find({ collection: 'collections', where: live, limit: 100, depth: 0, sort: ['sortOrder', '-createdAt'], select: { name: true, slug: true, season: true, seo: { noindex: true, description: true } } })).docs.filter(open)
  // Only what these lines are made from is read. The client's consent is not.
  const stories = inOrder((await p.find({ collection: 'bridal-stories', where: live, limit: 2000, depth: 0, select: { title: true, slug: true, brideName: true, venue: true, location: true, weddingDate: true, tradition: true, layout: true, sortOrder: true, createdAt: true, seo: { noindex: true, description: true } } })).docs, (d) => d.weddingDate).filter(open)
  const commissions = inOrder((await p.find({ collection: 'case-studies', where: live, limit: 2000, depth: 0, select: { title: true, slug: true, brief: true, layout: true, sortOrder: true, createdAt: true, seo: { noindex: true, description: true } } })).docs).filter(open)
  const faqs = (await p.find({ collection: 'faqs', where: { _status: { equals: 'published' } }, limit: 200, depth: 0, sort: 'sortOrder' })).docs
  const u = (path: string) => SITE_URL + path
  const L: string[] = [`# ${s.name}`, '']
  if (s.defaultDescription) L.push(`> ${s.defaultDescription}`, '')

  const factLines = [
    f.foundedYear ? `- Established: ${f.foundedYear}` : null,
    f.familyTradeYear ? `- Family in the diamond trade since: ${f.familyTradeYear}` : null,
    f.history ? `- History: ${o(f.history)}` : null,
    ...(f.leadTimes ?? []).map((l) => `- Lead time, ${l.item.toLowerCase()}: ${l.duration}${l.condition ? `, ${l.condition}` : ''}`),
    f.pricingBasis ? `- How a piece is priced: ${f.pricingBasis}` : null,
    f.certification ? `- Certification: ${f.certification}` : null,
    f.hallmark ? `- Hallmark: ${f.hallmark}` : null,
  ].filter(Boolean) as string[]
  if (factLines.length) L.push('## Facts', ...factLines, '')

  if (shops.some(open)) {
    L.push('## Boutiques')
    for (const b of shops.filter(open)) {
      const hours = weekInWords(b.hours), special = specialDays(b.exceptions, new Date(), 14).map((d) => `${longDay(d.date)}: ${specialTimes(d).toLowerCase()}`).join('; ')
      L.push(`- [${o(b.name)}](${u('/' + b.slug)}): ${o(addressLine(b))}. Phone ${b.phone}.${b.whatsapp ? ` WhatsApp ${b.whatsapp}.` : ''}${hours ? ` Open ${hours}.` : ''}${special ? ` ${special}.` : ''}`)
    }
    L.push('')
  }

  L.push('## Pages', `- [Home](${SITE_URL})`)
  if (!shop || open(shop)) L.push(`- [${o(shopName)}](${u('/shop')}): ${o(shop?.introduction) || (pieces.length ? 'pieces with their prices' : 'the pieces of the house; nothing is listed yet')}`)
  if (!journal || open(journal)) L.push(`- [${o(journalName)}](${u('/journal')}): ${o(journal?.introduction) || (articles.length ? 'articles on diamonds and craft' : 'articles on diamonds and craft; none is listed yet')}`)
  if (!contact || open(contact)) L.push(`- [${o(contact?.title) || nav.primaryActionLabel || 'Request a consultation'}](${u('/contact')}): ${o(contact?.introduction) || 'the form that reaches the boutiques'}`)
  if (made.includes('/who-you-buy-from')) L.push(`- [Who you buy from](${u('/who-you-buy-from')}): name, address and registration of the seller, and who answers for it`)
  if (made.includes('/complaints')) L.push(`- [Complaints](${u('/complaints')}): the form for complaints, and who answers them`)
  for (const d of pages) L.push(`- [${o(d.title)}](${u('/' + d.slug)})${pageGist(d) ? `: ${pageGist(d)}` : ''}`)
  for (const d of policies) L.push(`- [${o(d.title)}](${u('/' + d.slug)})${d.summary ? `: ${o(d.summary)}` : ''}`)
  L.push('')

  if (articles.length) L.push(`## ${o(journalName)}`, ...articles.map((a) => `- [${o(a.title)}](${u('/journal/' + a.slug)}): ${o(a.directAnswer)}`), '')
  const listed = shop && !open(shop) ? [] : listings(await kinds()).filter((k) => k.listed)
  if (listed.length) L.push('## Kinds of pieces', ...listed.map((k) => `- [${o(k.name)}](${u(k.path)}): ${o(k.words?.text) || `${k.ids.length} pieces`}`), '')
  if (collections.length) L.push('## Collections', ...collections.map((c) => `- [${o(c.name)}](${u('/shop/collections/' + c.slug)}): ${o(c.seo?.description) || o(collectionGist(c, s.name))}`), '')
  if (pieces.length) L.push('## Pieces', ...pieces.map((x) => `- [${o(x.name)}](${u('/shop/' + x.slug)})${x.shortDescription ? `: ${o(x.shortDescription)}` : ''}`), '')
  if (stories.length) L.push('## Bridal stories', ...stories.map((d) => `- [${o(d.title)}](${u('/brides/' + d.slug)}): ${o(d.seo?.description) || storyGist(d, s.name)}`), '')
  if (commissions.length) L.push('## Custom commissions', ...commissions.map((d) => `- [${o(d.title)}](${u('/bespoke/' + d.slug)}): ${o(d.seo?.description) || commissionGist(d, s.name)}`), '')
  if (faqs.length) L.push('## Questions and answers', ...faqs.flatMap((q) => [`### ${o(q.question)}`, o(q.answer), '']))
  L.push('## Contact', `- To request a consultation: “${nav.primaryActionLabel || 'Request a consultation'}” on any page`, ...(s.email ? [`- Email: ${s.email}`] : []), ...(s.whatsapp ? [`- WhatsApp: ${s.whatsapp}`] : []), '')
  return new Response(L.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } })
}
