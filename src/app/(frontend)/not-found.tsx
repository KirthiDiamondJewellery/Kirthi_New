import Link from 'next/link'

export const metadata = { title: 'Page not found', robots: { index: false } }

export default function NotFound() {
  return (
    <section className="wrap page">
      <p className="mono">404</p>
      <h1>This page is not here.</h1>
      <p className="lede">The address may have changed, or the page may have been removed.</p>
      <p className="actions"><Link className="btn primary" href="/">Go to the home page</Link><Link className="btn" href="/shop">The Boutique</Link><Link className="btn" href="/journal">The Journal</Link></p>
    </section>
  )
}
