import { notFound } from 'next/navigation'

/** How far a complaint has come (13.8). Not built yet (builder C): there is no such page. */
export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
export default function Complaint() { notFound() }
