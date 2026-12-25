import { WayOn } from '@/components/WayOn'

export const metadata = { title: 'Page not found', robots: { index: false } }

export default function NotFound() {
  return <WayOn title="This page is not here." text="The address may have changed, or the page may have been removed." />
}
