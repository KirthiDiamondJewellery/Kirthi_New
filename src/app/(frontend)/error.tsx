'use client'

import Link from 'next/link'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="wrap page">
      <p className="mono">Something went wrong</p>
      <h1>This page could not be shown.</h1>
      <p className="lede">The fault is ours, not yours. Try again, or return to the home page.</p>
      <p className="actions"><button className="btn primary" onClick={() => reset()}>Try again</button><Link className="btn" href="/">Go to the home page</Link></p>
    </section>
  )
}
