'use client'
import { useSyncExternalStore } from 'react'
import { tel } from '@/lib/contact'

/** The numbers of the boutiques, written in when the site is built: this page is for the moment when nothing can be read. */
const numbers = JSON.parse(process.env.HOUSE_NUMBERS || '[]') as { place: string; phone: string }[]

const never = () => () => {}
/** Somebody who comes back from paying may meet this page. Which address it stands in for, only the browser knows. */
function Paying() {
  const paying = useSyncExternalStore(never, () => /^\/order(\/|$)/.test(location.pathname), () => false)
  return paying ? <p>If you have just paid, please do not pay a second time: the payment reaches us even when this page does not open.</p> : null
}

export function Broken({ retry }: { retry: () => void }) {
  return (
    <section className="wrap page">
      <h1>This page could not be shown.</h1>
      <p className="lede">The fault is ours, not yours. {numbers.length ? 'Please try again in a moment, or call us.' : 'Please try again in a moment.'}</p>
      <Paying />
      <p className="actions"><button className="btn primary" type="button" onClick={() => retry()}>Try again</button>{' '}<a className="btn" href="/">Go to the home page</a></p>
      {numbers.length ? <p className="actions">{numbers.flatMap((n) => [<a key={n.phone} className="btn" href={tel(n.phone)}>{n.place} {n.phone.replace(/ /g, '\u00a0')}</a>, ' '])}</p> : null}
    </section>
  )
}
