import { keepHouse } from '@/lib/housekeeping'
import { timedRoute } from '@/lib/timedCall'

/** Called by the host every night, shortly after midnight in India (see vercel.json). */
export const dynamic = 'force-dynamic'
export const GET = timedRoute('night', async (payload) => Response.json(await keepHouse(payload), { headers: { 'x-robots-tag': 'noindex' } }))
