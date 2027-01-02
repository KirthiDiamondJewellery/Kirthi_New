import { WayOn } from '@/components/WayOn'
import { navigation } from '@/lib/cms'
import { WORDS } from '@/lib/standardWords'

/** The page shown, with a 410 status, for an address marked as removed for good. Reached only through the proxy. */
export const metadata = { title: 'Page removed', robots: { index: false, follow: true } }

export default async function Removed() {
  return <WayOn own={(await navigation()).takenDown} standard={WORDS.takenDown} />
}
