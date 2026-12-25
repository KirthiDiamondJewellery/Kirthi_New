import { cms } from '@/lib/cms'
import { keepHouse } from '@/lib/housekeeping'
import { isTimedCall } from '@/lib/timedCall'

/** Called by the host every night, shortly after midnight in India (see vercel.json). */
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  if (!isTimedCall(request.headers)) return new Response('Not allowed.', { status: 401 })
  return Response.json(await keepHouse(await cms()), { headers: { 'x-robots-tag': 'noindex' } })
}
