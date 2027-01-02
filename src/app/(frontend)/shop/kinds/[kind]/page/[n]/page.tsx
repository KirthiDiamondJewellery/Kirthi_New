import { notFound } from 'next/navigation'
import { KindList } from '@/components/Lists'
import { NO_ENTRY } from '@/lib/ahead'
import { PER_PAGE } from '@/lib/addresses'
import { kindMeta, listOr } from '@/lib/kindPage'
import { pageNumber } from '@/lib/text'

export const generateStaticParams = async () => [{ kind: NO_ENTRY, n: NO_ENTRY }]
type Props = { params: Promise<{ kind: string; n: string }> }

export async function generateMetadata({ params }: Props) {
  const { kind, n } = await params
  return kindMeta(kind, pageNumber(n))
}

export default async function KindPages({ params }: Props) {
  const { kind, n } = await params, page = pageNumber(n)
  if (page < 2) notFound()
  const found = await listOr(kind)
  if (page > Math.ceil(found.of.ids.length / PER_PAGE.pieces)) notFound()
  return <KindList {...found} page={page} />
}
