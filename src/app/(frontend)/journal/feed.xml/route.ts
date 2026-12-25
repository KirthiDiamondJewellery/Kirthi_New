import { frame, journalTitle, publishedArticles, settings, SITE_URL } from '@/lib/cms'
import { searchTitle } from '@/lib/searchTitle'
import { oneLine } from '@/lib/text'

export const revalidate = 300
const esc = (s: string) => oneLine(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!)

/** The Journal as a feed, for readers, aggregators and the search engines that follow feeds. */
export async function GET() {
  const [s, articles, title, own] = await Promise.all([settings(), publishedArticles(), journalTitle(), frame('journal')])
  // An article hidden from search engines is left out here too.
  const items = articles.filter((a) => !a.seo?.noindex).map((a) => `<item><title>${esc(a.title)}</title><link>${SITE_URL}/journal/${a.slug}</link><guid isPermaLink="true">${SITE_URL}/journal/${a.slug}</guid><description>${esc(a.summary)}</description><pubDate>${new Date(a.publishedOn ?? a.createdAt).toUTCString()}</pubDate></item>`).join('')
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(searchTitle(title, s.name))}</title><link>${SITE_URL}/journal</link><description>${esc(own?.introduction || 'Articles on diamonds and craft.')}</description><language>en-IN</language><atom:link href="${SITE_URL}/journal/feed.xml" rel="self" type="application/rss+xml"/>${items}</channel></rss>`
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } })
}
