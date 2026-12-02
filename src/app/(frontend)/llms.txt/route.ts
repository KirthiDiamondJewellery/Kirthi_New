import { livePaths, settings, SITE_URL } from '@/lib/cms'

export const revalidate = 300

export async function GET() {
  const [s, paths] = await Promise.all([settings(), livePaths()])
  const body = [`# ${s.name}`, '', s.defaultDescription ? `> ${s.defaultDescription}` : null, '', '## Pages', ...[...paths].sort().map((p) => `- ${SITE_URL}${p === '/' ? '' : p}`), ''].filter((l) => l !== null).join('\n')
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
}
