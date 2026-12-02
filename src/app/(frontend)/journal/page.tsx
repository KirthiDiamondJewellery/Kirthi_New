import type { Metadata } from 'next'
import { JournalList } from '@/components/Lists'
import { pageMeta } from '@/lib/meta'

export const generateMetadata = (): Promise<Metadata> => pageMeta('/journal', { title: 'The Journal', description: 'Articles on diamonds and craft from Kirthi Diamond Jewellery.' })

export default function JournalIndex() {
  return <JournalList page={1} />
}
