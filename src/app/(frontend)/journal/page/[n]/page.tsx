import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JournalList } from '@/components/Lists'
import { articlesPage } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'

export const generateStaticParams = async () => []
type Props = { params: Promise<{ n: string }> }
const number = (n: string) => (/^[1-9]\d{0,3}$/.test(n) ? Number(n) : 0)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = number((await params).n)
  return pageMeta(`/journal/page/${n}`, { title: `The Journal, page ${n}`, description: `Articles on diamonds and craft from Kirthi Diamond Jewellery, page ${n}.` })
}

export default async function JournalPage({ params }: Props) {
  const n = number((await params).n)
  if (n < 2 || (await articlesPage(n)).docs.length === 0) notFound()
  return <JournalList page={n} />
}
