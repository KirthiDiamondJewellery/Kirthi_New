import { notFound } from 'next/navigation'
import { KindList } from '@/components/Lists'
import { NO_ENTRY } from '@/lib/ahead'
import { kindMeta, listOr } from '@/lib/kindPage'

export const generateStaticParams = async () => [{ kind: NO_ENTRY }]
type Props = { params: Promise<{ kind: string }> }

export const generateMetadata = async ({ params }: Props) => kindMeta((await params).kind)

/** The pieces of one kind: rings, for example. */
export default async function KindPage({ params }: Props) {
  const { kind } = await params
  if (kind === NO_ENTRY) notFound()
  return <KindList {...await listOr(kind)} page={1} />
}
