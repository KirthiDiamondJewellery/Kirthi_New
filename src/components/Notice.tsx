import Link from 'next/link'
import { linked, notices } from '@/lib/cms'
import { noticeNow } from '@/lib/notices'
import { langOf, tie } from '@/lib/text'

/** One line above the header of every page, on its days: what a visitor has to know now. It goes with the page, and with a link the whole line leads there. */
export async function Notice() {
  const n = noticeNow(await notices(), new Date())
  if (!n) return null
  const to = n.link ? (await linked([{ link: n.link }]))[0]?.link : undefined, says = tie(n.text)
  return <aside className="notice" aria-label="Notice" lang={langOf(n.text)}>{to ? <Link href={to}>{says}</Link> : <p>{says}</p>}</aside>
}
