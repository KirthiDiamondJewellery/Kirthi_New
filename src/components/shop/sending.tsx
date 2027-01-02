'use client'
import { unstable_rethrow } from 'next/navigation'
import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { tie } from '@/lib/text'
import { boxOf } from './fields'

type State = { values: Record<string, string>; errors: Record<string, string>; form: string | null; n: number }
export type Action<S> = (before: S, form: FormData) => Promise<S>

/** Somebody has pressed the button and the form did not arrive: the network, or a site that was renewed in the meantime. */
const NOT_SENT = 'We could not accept the form. Please try once more, or call us.'

/**
 * What the form of a piece and the form for complaints have in common. Each is an ordinary form and works without script.
 * With it the answer comes without a new page, what was typed stays also when the network fails, and the first thing a
 * keyboard or a screen reader meets is what is wrong. `now` is the place where the answer stands.
 */
export function useSending<S extends State>(action: Action<S>, first: S) {
  const box = useRef<HTMLDivElement>(null)
  const sent = async (before: S, form: FormData): Promise<S> => {
    try { return await action(before, form) } catch (e) {
      // Next leads on to the order with an error of its own.
      unstable_rethrow(e)
      return { ...before, errors: {}, form: NOT_SENT, n: before.n + 1 }
    }
  }
  // On the server the action itself has to stand here: from that Next writes a form that a browser without script can send.
  const [state, send, busy] = useActionState<S, FormData>((typeof window === 'undefined' ? action : sent) as (before: Awaited<S>, form: FormData) => Promise<S>, first as Awaited<S>)
  /** `action={send}` is for a browser without script. React itself would put every field back to what was sent as soon as the answer is there, and on a slow line somebody has typed on by then. */
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = new FormData(e.currentTarget); if (!busy) startTransition(() => send(form)) }
  const { errors, form, n } = state, wrong = [...new Map(Object.entries(errors).map(([name, says]) => [boxOf(name), says]))], amiss = wrong.length > 0 || Boolean(form)
  useEffect(() => {
    if (!n) return
    box.current?.focus()
    const bare = document.title.replace(/^Error: /, '')
    document.title = amiss ? `Error: ${bare}` : bare
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for every answer
  }, [n])
  const now = (more?: ReactNode) => (
    <div id="now" ref={box} role="status" aria-atomic="true" tabIndex={-1} className={amiss ? 'errors' : undefined}>
      {wrong.length ? <><h2>{`Please look at ${wrong.length > 1 ? `these ${wrong.length} fields` : 'this field'} again`}</h2><ul>{wrong.map(([name, says]) => <li key={name}><a href={`#f-${name}`} onClick={(e) => { const to = document.getElementById(`f-${name}`); if (!to) return; e.preventDefault(); to.scrollIntoView({ block: 'center' }); to.focus({ preventScroll: true }) }}>{says}</a></li>)}</ul></> : null}
      {form ? <p>{tie(form)}</p> : null}
      {more}
    </div>
  )
  return { state, send, submit, busy, wrong: Object.fromEntries(wrong) as Record<string, string>, now }
}

/** The button of a form, and for a screen reader that the form is on its way. */
export const SendIt = ({ busy, children }: { busy: boolean; children: string }) => (
  <>
    <button className="btn primary" type="submit" aria-disabled={busy || undefined}>{busy ? 'One moment' : children}</button>
    <p className="vh" role="status">{busy ? 'One moment' : ''}</p>
  </>
)
/** Left empty by people, filled in by machines. */
export const ForMachines = () => <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
