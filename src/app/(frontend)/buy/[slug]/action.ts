'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cms } from '@/lib/cms'
import type { FormState } from '@/lib/orders/contract'
import { depsNow } from '@/lib/orders/deps'
import { placeOrder } from '@/lib/orders/place'
import { senderOf } from '@/lib/visitor'

/** What the form of a piece is sent to (builder C). It only says who sent it; whether something is ordered is decided in `placeOrder`. */
export async function sendOrder(slug: string, _before: FormState, form: FormData): Promise<FormState> {
  const answer = await placeOrder(depsNow(await cms()), { slug, form, sender: senderOf(await headers()) })
  if ('go' in answer) redirect(answer.go)
  return answer.state
}
