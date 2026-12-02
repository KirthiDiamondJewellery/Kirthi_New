import { signTime } from '@/lib/enquiry'

/** A fresh signed time stamp for a form that sits on a page built ahead of time. */
export const dynamic = 'force-dynamic'
export const GET = () => new Response(signTime(process.env.PAYLOAD_SECRET || 'dev'), { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
