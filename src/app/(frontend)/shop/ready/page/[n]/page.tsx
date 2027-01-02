import { notFound } from 'next/navigation'
import { KindList } from '@/components/Lists'
import { NO_ENTRY } from '@/lib/ahead'
import { PER_PAGE } from '@/lib/addresses'
import { kindMeta, listOr } from '@/lib/kindPage'
import { pageNumber } from '@/lib/text'

export const generateStaticParams = async () => [{ n: NO_ENTRY }]
type Props = { params: Promise<{ n: string }> }

export const generateMetadata = async ({ params }: Props) => kindMeta(null, pageNumber((await params).n))

export default async function ReadyPages({ params }: Props) {
  const page = pageNumber((await params).n)
  if (page < 2) notFound()
  const found = await listOr(null)
  if (page > Math.ceil(found.of.ids.length / PER_PAGE.pieces)) notFound()
  return <KindList {...found} page={page} />
}
