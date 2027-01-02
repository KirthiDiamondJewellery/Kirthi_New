import type { Payload } from 'payload'
import { BARE } from '@/lib/bareStyle'
import { cms } from '@/lib/cms'
import { tel } from '@/lib/contact'
import { fault } from '@/lib/fault'
import { depsNow } from '@/lib/orders/deps'
import { settle } from '@/lib/orders/settle'
import { checkReturn } from '@/lib/razorpay'
import { keysOf } from '@/lib/selling'

/**
 * The way back from Razorpay (12.2), which sends a buyer here once he has paid. The signature proves on which link that was;
 * whether the money is there is asked. Then he goes on to his order, so that no signature stays in the address.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const go = (to: string) => new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store' } })

export async function GET(request: Request) {
  const keys = keysOf(), back = keys && checkReturn(new URL(request.url).searchParams, keys.secret)
  if (!back) return go('/order/unknown')
  let payload: Payload | undefined
  try {
    payload = await cms()
    const { docs: [order] } = await payload.find({ collection: 'orders', where: { linkId: { equals: back.linkId } }, limit: 1, depth: 0, select: { linkId: true }, overrideAccess: true })
    return go(order ? `/order/${(await settle(depsNow(payload), order.id, 'return', { payment: back.paymentId })).token}` : '/order/unknown')
  } catch (e) {
    payload?.logger.error(fault(e), 'Somebody came back from Razorpay and could not be shown his order.')
    return new Response(notNow(), { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
  }
}

/** For the moment when nothing can be read. The numbers were written in when the site was built. It stands at the same address, so that trying again helps. */
function notNow() {
  const plain = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
  const call = (JSON.parse(process.env.HOUSE_NUMBERS || '[]') as { place: string; phone: string }[]).map((n) => `<a href="${plain(tel(n.phone))}">${plain(n.place)} ${plain(n.phone).replaceAll(' ', '&nbsp;')}</a>`).join(', ')
  return `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><title>We cannot open your order just now</title><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${BARE}a{color:inherit}</style></head>
<body><main class="wrap"><h1>We cannot open your order just now.</h1><p>The fault is ours. If you have paid, the payment reaches us all the same. Please do not pay a second time. Please try again in a moment${call ? `, or call us: ${call}` : ''}.</p><p class="actions"><a class="btn primary" href="">Try again</a></p></main></body></html>`
}
