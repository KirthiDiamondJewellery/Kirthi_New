import type { Metadata } from 'next'
import { BoutiqueList } from '@/components/Lists'
import { pageMeta } from '@/lib/meta'

export const generateMetadata = (): Promise<Metadata> => pageMeta('/shop', { title: 'The Boutique', description: 'Pieces from Kirthi Diamond Jewellery, to buy or to enquire about.' })

export default function Boutique() {
  return <BoutiqueList page={1} />
}
