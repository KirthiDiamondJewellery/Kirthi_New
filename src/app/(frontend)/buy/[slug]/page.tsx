import { notFound } from 'next/navigation'

/** The form of a piece (13.3 to 13.5). Not built yet (builder C): there is no such page. */
export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
export default function Buy() { notFound() }
