import { cms } from '@/lib/cms'
import { refreshGoldRate } from '@/lib/refreshGoldRate'

/** Called on a timer by the host (see vercel.json), which proves itself with a secret. Reads the gold rate and reprices. */
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Not allowed.', { status: 401 })
  const result = await refreshGoldRate(await cms())
  // A failed reading is an error in the host's list of calls too, not a success with a sad text.
  return Response.json(result, { status: result.outcome === 'failed' ? 503 : 200, headers: { 'x-robots-tag': 'noindex' } })
}
