'use client'
import { tel } from '@/lib/contact'

/** The numbers of the boutiques, written in when the site is built: this page is for the moment when nothing can be read. */
const numbers = JSON.parse(process.env.HOUSE_NUMBERS || '[]') as { place: string; phone: string }[]

export function Broken({ retry }: { retry: () => void }) {
  return (
    <section className="wrap page">
      <h1>This page could not be shown.</h1>
      <p className="lede">The fault is ours, not yours. {numbers.length ? 'Please try again in a moment, or call us.' : 'Please try again in a moment.'}</p>
      <p className="actions"><button className="btn primary" type="button" onClick={() => retry()}>Try again</button>{' '}<a className="btn" href="/">Go to the home page</a></p>
      {numbers.length ? <p className="actions">{numbers.flatMap((n) => [<a key={n.phone} className="btn" href={tel(n.phone)}>{n.place} {n.phone.replace(/ /g, '\u00a0')}</a>, ' '])}</p> : null}
    </section>
  )
}
