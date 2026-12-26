'use client'
import type { ReactNode } from 'react'
import { tie } from '@/lib/text'
import { fields } from './fields'
import { type Action, ForMachines, SendIt, useSending } from './sending'

export type Complaining = {
  values: Record<string, string>; errors: Record<string, string>; form: string | null; n: number
  /** What was recorded. It is shown once, and nowhere else on the site. */
  kept: null | { number: string; received: string; settles: string; officer: string; address: string; told: [what: string, said: string][] }
}

/** The form for complaints (13.8). It works as the form of a piece does. Once a complaint is recorded, what was recorded stands in its place. */
export function ComplaintForm({ action, first, lead, notice }: { action: Action<Complaining>; first: Complaining; lead: ReactNode; notice: string }) {
  const { state: { values, kept }, send, busy, wrong, now } = useSending(action, first)
  if (kept) return (
    <section className="wrap">
      {now(<><h2>Your complaint has the number {kept.number}.</h2><p>{tie(`We received it on ${kept.received}. ${kept.officer} settles it by ${kept.settles}. This is what we have recorded:`)}</p></>)}
      <dl className="given">{kept.told.map(([what, said]) => <div key={what}><dt>{what}</dt><dd>{said}</dd></div>)}</dl>
      <p>Please photograph or print this page. You can follow the complaint at <a href={kept.address.replace(/^https?:\/\/[^/]+/, '')}>{kept.address.replace(/^https?:\/\//, '')}</a>.</p>
    </section>
  )
  const { field } = fields(values, wrong)
  return (
    <section className="wrap">
      {lead}
      {now()}
      <form className="order-form" action={send} noValidate onSubmit={(e) => { if (busy) e.preventDefault() }}>
        <ForMachines />
        {field('name', 'Your name', null, { autoComplete: 'name' })}
        <fieldset className="choice" aria-describedby="f-reach-hint">
          <legend>Phone or e-mail</legend>
          <span id="f-reach-hint" className="hint">One of the two is enough. With an e-mail address you get a copy at once. With a telephone number only, we send it by WhatsApp or post.</span>
          {field('phone', 'Phone', null, { type: 'tel', autoComplete: 'tel' })}
          {field('email', 'E-mail', null, { type: 'email', autoComplete: 'email' })}
        </fieldset>
        {field('orderNumber', 'Order number (optional)', null, { autoComplete: 'off' })}
        {field('text', 'What happened?', 'You can also tell us here if something on this site is misleading.', { lines: 7 })}
        <p className="note">{tie(notice)}</p>
        <SendIt busy={busy}>Send the complaint</SendIt>
      </form>
    </section>
  )
}
