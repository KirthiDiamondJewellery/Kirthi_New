import { cms } from '@/lib/cms'
import { depsNow } from '@/lib/orders/deps'
import { tidy } from '@/lib/orders/tidy'
import { isTimedCall } from '@/lib/timedCall'

/** Called by the host every ten minutes (see vercel.json). Not finished yet (builder B): `tidy` still answers that it did nothing. */
export const dynamic = 'force-dynamic'
export const maxDuration = 60
export async function GET(request: Request) {
  if (!isTimedCall(request.headers)) return new Response('Not allowed.', { status: 401 })
  return Response.json(await tidy(depsNow(await cms())), { headers: { 'x-robots-tag': 'noindex' } })
}
