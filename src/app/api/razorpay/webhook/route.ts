import type { Payload } from 'payload'
import { cms } from '@/lib/cms'
import { fault } from '@/lib/fault'
import { indiaDate } from '@/lib/india'
import { depsNow } from '@/lib/orders/deps'
import { raise } from '@/lib/orders/events'
import { store, workOn } from '@/lib/orders/messages'
import { checkMessage } from '@/lib/razorpay'
import { keysOf } from '@/lib/selling'

/**
 * Razorpay's messages (12.1). Each is answered as soon as it is stored, and what it leads to comes after that. Razorpay sends
 * again what is not answered with 200, and after a day of that it switches this address off: so of what it has signed, only
 * what could not be stored is refused.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const LONGEST = 200_000
const say = (status: number, text: string) => new Response(text, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  const keys = keysOf()
  if (!keys) return say(503, 'Not set up.')
  if (Number(request.headers.get('content-length')) > LONGEST) return say(413, 'Too long.')
  const raw = await request.text()
  if (Buffer.byteLength(raw) > LONGEST) return say(413, 'Too long.')
  const signed = checkMessage(raw, request.headers.get('x-razorpay-signature'), keys.webhook)
  let payload: Payload | undefined
  try {
    payload = await cms()
    const deps = depsNow(payload), key = signed ? await store(deps, raw, request.headers.get('x-razorpay-event-id')) : null
    // Nothing of a message that somebody else has written is kept, only that there was one.
    if (!signed) deps.later(() => raise(deps, 'signature', { fact: indiaDate(deps.now()) }))
    else if (key) deps.later(() => workOn(deps, key))
  } catch (e) {
    payload?.logger.error(fault(e), 'A message from Razorpay could not be stored.')
    if (signed) return say(500, 'Not stored.')
  }
  return signed ? say(200, 'Stored.') : say(400, 'Not signed by Razorpay.')
}
