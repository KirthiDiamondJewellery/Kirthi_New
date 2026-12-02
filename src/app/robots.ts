import type { MetadataRoute } from 'next'
import { AI_AGENTS } from '@/lib/aiAgents'
import { settings, SITE_URL } from '@/lib/cms'

/** Only the live site is open. Previews and test copies are closed to every crawler. */
const isLive = !process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production'

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!isLive) return { rules: [{ userAgent: '*', disallow: '/' }] }
  const s = await settings()
  const closed = ['/admin', '/api/']
  // Photographs and film are served from under /api/ and must stay open to image search.
  const open = { allow: ['/', '/api/media/file/'], disallow: closed }
  return {
    rules: [
      { userAgent: '*', ...open },
      ...AI_AGENTS.map(({ agent, use }) => {
        // Search engines stay open whatever the AI settings say.
        const allowed = use === 'engine' ? true : use === 'training' ? s.aiTraining !== false : s.aiCrawlers !== false
        return allowed ? { userAgent: agent, ...open } : { userAgent: agent, disallow: '/' }
      }),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
