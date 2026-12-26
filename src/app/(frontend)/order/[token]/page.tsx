import { notFound } from 'next/navigation'

/** An order as its buyer sees it (13.6, 13.7). Not built yet (builder C): no order is found, not even at /order/unknown. */
export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
export default function TheOrder() { notFound() }
