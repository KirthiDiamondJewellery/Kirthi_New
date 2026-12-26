import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JournalList } from '@/components/Lists'
import { NO_ENTRY } from '@/lib/ahead'
import { articlesPage, frame, journalTitle, settings } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'

export const generateStaticParams = async () => [{ n: NO_ENTRY }]
type Props = { params: Promise<{ n: string }> }
const number = (n: string) => (/^[1-9]\d{0,3}$/.test(n) ? Number(n) : 0)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = number((await params).n)
  const [title, s, own] = await Promise.all([journalTitle(), settings(), frame('journal')])
  return pageMeta(`/journal/page/${n}`, { title: `${title}, page ${n}`, description: `Articles on diamonds and craft from ${s.name}, page ${n}.` }, { noindex: own?.seo?.noindex })
}

export default async function JournalPage({ params }: Props) {
  const n = number((await params).n)
  if (n < 2 || (await articlesPage(n)).docs.length === 0) notFound()
  return <JournalList page={n} />
}
