import type { Metadata } from 'next'
import { JournalList } from '@/components/Lists'
import { articlesPage, frame, journalTitle, settings } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'

export async function generateMetadata(): Promise<Metadata> {
  const [own, title, list, s] = await Promise.all([frame('journal'), journalTitle(), articlesPage(1), settings()])
  const standard = list.totalDocs ? `Articles on diamonds and craft from ${s.name}.` : `Writing on diamonds and craft from ${s.name}. No article is listed yet.`
  return pageMeta('/journal', { title, description: own?.introduction || standard }, own?.seo)
}

export default function JournalIndex() {
  return <JournalList page={1} />
}
