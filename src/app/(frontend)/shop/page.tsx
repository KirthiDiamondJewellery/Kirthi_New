import type { Metadata } from 'next'
import { BoutiqueList } from '@/components/Lists'
import { boutiques, frame, piecesPage, settings, shopTitle } from '@/lib/cms'
import { atTheBoutiques } from '@/lib/contact'
import { pageMeta } from '@/lib/meta'

export async function generateMetadata(): Promise<Metadata> {
  const [own, title, list, s, shops] = await Promise.all([frame('shop'), shopTitle(), piecesPage(1), settings(), boutiques()])
  const standard = list.totalDocs ? `Pieces from ${s.name}, with their prices.` : `The pieces of ${s.name}. Nothing is listed yet: ask ${atTheBoutiques(shops) || 'us'}.`
  return pageMeta('/shop', { title, description: own?.introduction || standard }, own?.seo)
}

export default function Boutique() {
  return <BoutiqueList page={1} />
}
