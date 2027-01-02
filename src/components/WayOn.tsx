import Link from 'next/link'
import { journalTitle, shopTitle } from '@/lib/cms'
import { langOf, tie } from '@/lib/text'

type Words<T = string> = { title: T; text: T }

/** For an address with nothing to show: says so, in the words of the house where it has written some, and offers three ways on. */
export async function WayOn({ own, standard }: { own?: Partial<Words<string | null>>; standard: Words }) {
  const [shop, journal] = await Promise.all([shopTitle(), journalTitle()])
  const title = own?.title?.trim() || standard.title, text = own?.text?.trim() || standard.text
  return (
    <section className="wrap page">
      <h1 lang={langOf(title)}>{tie(title, 'title')}</h1>
      <p className="lede">{tie(text)}</p>
      <p className="actions"><Link className="btn primary" href="/">Go to the home page</Link>{' '}<Link className="btn" href="/shop">{shop}</Link>{' '}<Link className="btn" href="/journal">{journal}</Link></p>
    </section>
  )
}
