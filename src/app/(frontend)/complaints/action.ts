'use server'
import { numbersToCall } from '@/lib/callUs'
import type { FormState } from '@/lib/orders/contract'
import { readForm } from '@/lib/orders/form'

/** What the form for complaints is sent to. Not built yet (builder C): nothing is recorded, and it says so and whom to call. What was typed comes back. */
export async function complain(_before: FormState, form: FormData): Promise<FormState> {
  return { values: readForm(form), errors: {}, form: `Your complaint could not be recorded just now. Please call ${await numbersToCall()}.`, quote: null, seal: null, n: Date.now() }
}
