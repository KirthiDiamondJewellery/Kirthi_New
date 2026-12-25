import { cms, livePaths } from '@/lib/cms'
import { normalisePath } from '@/lib/redirects'

/**
 * The list the proxy works from: every address that exists right now, and every redirect.
 * Reading it costs two small queries, and the proxy reads it at most once every few seconds,
 * however many visitors or scanners arrive.
 */
export const dynamic = 'force-dynamic'
export async function GET() {
  const [paths, redirects] = await Promise.all([
    livePaths(),
    (await cms()).find({ collection: 'redirects', limit: 0, depth: 0, pagination: false, select: { from: true, to: true, permanent: true, gone: true } }),
  ])
  // An old address is named only while the page it leads to is there. What a client's story was called is nobody's
  // business once it is taken down. Files and other sites are not on the list of pages, so they pass.
  const leads = (to?: string | null) => Boolean(to) && (/^https?:|\.\w+$/i.test(to!) || paths.has(normalisePath(to!)))
  const rules = redirects.docs.filter((r) => r.gone || leads(r.to)).map(({ from, to, permanent, gone }) => ({ from, to, permanent, gone }))
  return Response.json({ paths: [...paths], redirects: rules }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
}
