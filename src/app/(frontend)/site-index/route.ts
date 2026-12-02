import { cms, livePaths } from '@/lib/cms'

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
  return Response.json({ paths: [...paths], redirects: redirects.docs.map(({ from, to, permanent, gone }) => ({ from, to, permanent, gone })) }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
}
