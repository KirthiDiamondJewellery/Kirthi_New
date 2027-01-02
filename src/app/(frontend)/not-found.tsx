import { WayOn } from '@/components/WayOn'
import { navigation } from '@/lib/cms'
import { WORDS } from '@/lib/standardWords'

export const metadata = { title: 'Page not found', robots: { index: false } }

export default async function NotFound() {
  return <WayOn own={(await navigation()).notHere} standard={WORDS.notHere} />
}
