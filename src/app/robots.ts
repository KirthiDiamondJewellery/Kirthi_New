import type { MetadataRoute } from 'next'
import { settings, SITE_URL } from '@/lib/cms'

const AI = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'CCBot']

export default async function robots(): Promise<MetadataRoute.Robots> {
  const s = await settings()
  const closed = ['/admin', '/api/']
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: closed }, ...AI.map((userAgent) => (s.aiCrawlers === false ? { userAgent, disallow: '/' } : { userAgent, allow: '/', disallow: closed }))],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
