'use server'
import { refresh } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cms } from '@/lib/cms'
import type { FormState } from '@/lib/orders/contract'
import { depsNow } from '@/lib/orders/deps'
import { atFault, placeOrder } from '@/lib/orders/place'
import { senderOf } from '@/lib/visitor'

/**
 * What the form of a piece is sent to. It only says who sent it; whether something is ordered is decided in `placeOrder`.
 * The page is made anew with the answer: at another price there may be other terms, a PAN to ask for, or no courier.
 * Not when the site itself has failed: the page would fail as well, and take with it the answer and all that was typed.
 */
export async function sendOrder(slug: string, _before: FormState, form: FormData): Promise<FormState> {
  const answer = await placeOrder(depsNow(await cms()), { slug, form, sender: senderOf(await headers()) })
  if ('go' in answer) redirect(answer.go)
  if (!atFault(answer.state.form)) refresh()
  // The State stands on the page once it is chosen how the piece is received. Until then nobody is led to a field that he cannot see.
  const { state } = answer, { state: _unseen, ...errors } = state.errors
  return errors.delivery ? { ...state, errors } : state
}
