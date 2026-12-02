import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BoutiqueList } from '@/components/Lists'
import { piecesPage } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'

export const generateStaticParams = async () => []
type Props = { params: Promise<{ n: string }> }
const number = (n: string) => (/^[1-9]\d{0,3}$/.test(n) ? Number(n) : 0)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = number((await params).n)
  return pageMeta(`/shop/page/${n}`, { title: `The Boutique, page ${n}`, description: `Pieces from Kirthi Diamond Jewellery, page ${n}.` })
}

export default async function BoutiquePage({ params }: Props) {
  const n = number((await params).n)
  if (n < 2 || (await piecesPage(n)).docs.length === 0) notFound()
  return <BoutiqueList page={n} />
}
