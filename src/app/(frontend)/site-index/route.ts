import { cms, livePaths } from '@/lib/cms'
import { isFile, tidyAddress } from '@/lib/redirects'

/**
 * The list the proxy works from: every address that exists right now, and every redirect.
 * Reading it costs a small query for each kind of entry and one for the redirects. Each running copy of the site reads it
 * at most once a second, however many visitors or scanners arrive.
 */
export const dynamic = 'force-dynamic'
export async function GET() {
  const [paths, redirects] = await Promise.all([
    livePaths(),
    (await cms()).find({ collection: 'redirects', limit: 0, depth: 0, pagination: false, select: { from: true, to: true, permanent: true, gone: true } }),
  ])
  // An old address is named only while the page it leads to is there. What a client's story was called is nobody's
  // business once it is taken down. Files and other sites are not on the list of pages, so they pass.
  const leads = (to: string) => /^https?:/.test(to) || isFile(to) || paths.has(to)
  const rules = redirects.docs.filter((r) => r.gone || (r.to && leads(tidyAddress(r.to)))).map(({ from, to, permanent, gone }) => ({ from, to, permanent, gone }))
  return Response.json({ paths: [...paths], redirects: rules }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
}
