import Link from 'next/link'

/** For an address with nothing to show: says so in a sentence, and offers three ways on. */
export function WayOn({ title, text }: { title: string; text: string }) {
  return (
    <section className="wrap page">
      <h1>{title}</h1>
      <p className="lede">{text}</p>
      <p className="actions"><Link className="btn primary" href="/">Go to the home page</Link><Link className="btn" href="/shop">The Boutique</Link><Link className="btn" href="/journal">The Journal</Link></p>
    </section>
  )
}
