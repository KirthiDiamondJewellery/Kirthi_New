/** The key that proves to IndexNow (Bing, and through it ChatGPT search and Copilot) that this site sent the update. */
export const dynamic = 'force-dynamic'
export function GET() {
  const key = process.env.INDEXNOW_KEY
  return key ? new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8' } }) : new Response('Not found', { status: 404 })
}
