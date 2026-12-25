import { health } from '@/lib/health'

/** For a service outside that looks every few minutes whether the site works. It says nothing that a stranger could use. */
export const dynamic = 'force-dynamic'
export async function GET() {
  const state = await health()
  return Response.json(state, { status: state.ok ? 200 : 503, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
}
