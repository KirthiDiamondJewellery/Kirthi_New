import Link from 'next/link'
import { journalTitle, shopTitle } from '@/lib/cms'

/** For an address with nothing to show: says so in a sentence, and offers three ways on. */
export async function WayOn({ title, text }: { title: string; text: string }) {
  const [shop, journal] = await Promise.all([shopTitle(), journalTitle()])
  return (
    <section className="wrap page">
      <h1>{title}</h1>
      <p className="lede">{text}</p>
      <p className="actions"><Link className="btn primary" href="/">Go to the home page</Link>{' '}<Link className="btn" href="/shop">{shop}</Link>{' '}<Link className="btn" href="/journal">{journal}</Link></p>
    </section>
  )
}
