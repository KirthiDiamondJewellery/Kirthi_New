import type { Deps, FormState } from './contract'
import { readForm } from './form'

/** The form arrives (section 9). Not built yet (builder B): nothing is ordered, and whoever sent it hears that nothing can be bought at the moment. What was typed comes back. */
export async function placeOrder(deps: Deps, x: { slug: string; form: FormData; sender: string }): Promise<{ go: string } | { state: FormState }> {
  return { state: { values: readForm(x.form), errors: {}, form: 'Online buying is closed at the moment. Please ask us about this piece.', quote: null, seal: null, n: deps.now().getTime() } }
}
