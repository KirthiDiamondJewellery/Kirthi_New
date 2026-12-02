import { cms } from '@/lib/cms'
import { refreshGoldRate } from '@/lib/refreshGoldRate'

/** Called on a timer by the host (see vercel.json), which proves itself with a secret. Reads the gold rate and reprices. */
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Not allowed.', { status: 401 })
  return Response.json(await refreshGoldRate(await cms()), { headers: { 'x-robots-tag': 'noindex' } })
}
