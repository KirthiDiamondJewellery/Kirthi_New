import { seller } from '@/lib/cms'
import { chats, tel } from '@/lib/contact'
import { indiaDate } from '@/lib/india'
import type { Site } from '@/lib/orders/contract'
import { opensAt, openWhen } from '@/lib/orders/days'
import { hour, weekday } from '@/lib/orders/words'
import { tie } from '@/lib/text'

/** When somebody can be reached again, while every boutique is closed. While nobody has entered the hours, nothing is said of them. */
function again({ boutiques, now }: Site) {
  const at = opensAt(now, boutiques), inDays = (n: number) => indiaDate(new Date(now.getTime() + n * 86_400_000))
  if (at <= now || !boutiques.some((b) => b.hours?.length)) return null
  return `We answer again ${indiaDate(at) === inDays(0) ? 'today' : indiaDate(at) === inDays(1) ? 'tomorrow' : `on ${weekday(at)},`} from ${hour(at)}, India time.`
}

/** The numbers of the boutiques, each large enough for a finger, and on the pages of buying every other way to reach the house. */
export async function Reach({ all }: { all?: boolean }) {
  const { boutiques, house, s } = await seller(), email = s.customerEmail?.trim() || house.email
  return (
    <ul className="reach">
      {boutiques.map((b) => <li key={b.id}>{b.locality}: <a href={tel(b.phone)}>{tie(b.phone)}</a></li>)}
      {all ? chats(boutiques, house.whatsapp).map((c) => <li key={c.key}><a href={c.href}>{c.label}</a></li>) : null}
      {all && email ? <li>Write to us: <a href={`mailto:${email}`}>{email}</a></li> : null}
    </ul>
  )
}

/** A sentence of the house. Whom it names can be called or written to from there, on every telephone and not only where the browser guesses a number. */
export function Callable({ line, site: { boutiques, house: { complaints } } }: { line: string; site: Site }) {
  const ways = [...boutiques.map((b) => b.phone), complaints?.phone, complaints?.email].filter((x): x is string => Boolean(x)).sort((a, b) => b.length - a.length)
  // Split at a group, every second part is one of them.
  const parts = ways.length ? line.split(new RegExp(`(${ways.map((w) => w.replace(/[^\w ]/g, '\\$&')).join('|')})`)) : [line]
  return parts.map((part, i) => (i % 2 ? <a key={i} href={part.includes('@') ? `mailto:${part}` : tel(part)}>{tie(part)}</a> : tie(part)))
}

/** “Would you rather talk to us?”, the last block of every page of buying (13.1). `hold` stands where a piece can still be held for somebody. These pages are made anew for every visitor, so they can say when somebody answers. */
export async function AskUs({ hold }: { hold?: boolean }) {
  const site = await seller(), closed = again(site)
  return (
    <section className="wrap">
      <h2 className="sec">Would you rather talk to us?</h2>
      <Reach all />
      <p className="note">{tie([openWhen(site.boutiques), closed, closed && hold && 'Write to us, and we will see whether we can hold the piece.'].filter(Boolean).join(' '))}</p>
    </section>
  )
}
