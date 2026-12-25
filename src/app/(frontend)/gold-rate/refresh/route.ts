import { refreshGoldRate } from '@/lib/refreshGoldRate'
import { timedRoute } from '@/lib/timedCall'

/** Called on a timer by the host (see vercel.json), which proves itself with a secret. Reads the gold rate and reprices. */
export const dynamic = 'force-dynamic'
export const GET = timedRoute('gold rate', async (payload) => {
  const result = await refreshGoldRate(payload)
  // A failed reading is an error in the host's list of calls too, not a success with a sad text.
  return Response.json(result, { status: result.outcome === 'failed' ? 503 : 200, headers: { 'x-robots-tag': 'noindex' } })
})
