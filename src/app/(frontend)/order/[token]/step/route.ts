import { caseOf, markOf, says } from '@/components/shop/says'
import { cms, seller } from '@/lib/cms'
import { fault } from '@/lib/fault'
import type { SaidCode } from '@/lib/orders/contract'
import { depsNow } from '@/lib/orders/deps'
import { readForm } from '@/lib/orders/form'
import { orderNow } from '@/lib/orders/rules'
import { step } from '@/lib/orders/steps'

export const dynamic = 'force-dynamic'
const to = (address: string) => new Response(null, { status: 303, headers: { location: address, 'cache-control': 'no-store' } })

/**
 * What the buttons of an order are sent to (13.6): ordinary forms with the field `do`. It makes the step and leads back to
 * the page of the order, which says what came of it. Nothing that was typed goes into an address. The page's own script
 * asks here as well whether something has changed, and is answered with `{ mark, says }`.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, asks = request.headers.get('accept')?.includes('application/json'), back = (at: string, code: SaidCode) => to(`/order/${at}?said=${code}#now`)
  try {
    const payload = await cms(), x = await orderNow(payload, { token })
    if (!x) return asks ? new Response(null, { status: 404 }) : to('/order/unknown')
    const { do: name, ...input } = readForm(await request.formData()), slug = x.order.pieceCopy?.slug
    // To the form of another piece, which reads the details of this order by its address.
    if (name === 'another') return /^[a-z0-9-]+$/.test(input.piece ?? '') ? to(`/buy/${input.piece}?from=${token}`) : back(token, 'missing')
    const made = await step(depsNow(payload), x.order.id, name ?? '', input, { kind: 'buyer' })
    if (asks) {
      const now = await orderNow(payload, { id: x.order.id }), site = await seller()
      return Response.json(now ? { mark: markOf(now, site.now), says: caseOf(now, site.now) === 'paid' ? 'Your payment has arrived.' : (says(now, site, null).lines[0] ?? '') } : {}, { headers: { 'cache-control': 'no-store' } })
    }
    if (!made.ok) return back(token, made.code)
    return name === 'again' && slug ? to(`/buy/${slug}?from=${made.order.token}`) : back(made.order.token ?? token, made.code)
  } catch (e) {
    console.error('A step of a buyer failed.', fault(e))
    return asks ? new Response(null, { status: 503 }) : back(token, 'fault')
  }
}
