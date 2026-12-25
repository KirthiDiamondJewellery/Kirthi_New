import { WayOn } from '@/components/WayOn'

/** The page shown, with a 410 status, for an address marked as removed for good. Reached only through the proxy. */
export const metadata = { title: 'Page removed', robots: { index: false, follow: true } }

export default function Removed() {
  return <WayOn title="This page has been taken down." text="It was removed on purpose and has not moved to another address." />
}
