type Settings = Record<string, string | undefined>
const main = (version: string) => version.trim().split('.')[0]

/** The house's address: complete, over https, with nothing behind it. */
const isAddress = (v?: string) => { try { const u = new URL(v ?? ''); return u.protocol === 'https:' && u.hostname.includes('.') && u.pathname === '/' && !u.search } catch { return false } }

/**
 * What is not ready for a deployment, in words for the person who makes it. Everything is said at once: nobody should
 * have to deploy five times to learn of five gaps. The live site asks for more than a preview, because there each of
 * these gaps would go unnoticed until a customer finds it.
 */
export function notReady(settings: Settings, node: { running: string; pinned: string }): string[] {
  const out: string[] = []
  const live = settings.VERCEL_ENV === 'production'
  if (main(node.running) !== main(node.pinned)) out.push(`This runs on Node ${node.running}, and the site is made for Node ${main(node.pinned)}. Choose ${main(node.pinned)}.x in the host’s settings.`)
  if (!settings.DATABASE_URL) out.push('DATABASE_URL is not set. Nothing works without a database.')
  if ((settings.PAYLOAD_SECRET ?? '').length < 32) out.push('PAYLOAD_SECRET is missing or shorter than 32 characters. It protects every sign-in, so it has to be long and random.')
  if (!live) return out
  if (!isAddress(settings.NEXT_PUBLIC_SITE_URL)) out.push(`NEXT_PUBLIC_SITE_URL has to be the full address of the site, such as https://kirthidiamonds.com. It is ${settings.NEXT_PUBLIC_SITE_URL ? `“${settings.NEXT_PUBLIC_SITE_URL}”` : 'not set'}. The sitemap, shared links and e-mails are made from it.`)
  if ((settings.CRON_SECRET ?? '').length < 16) out.push('CRON_SECRET is missing or shorter than 16 characters. Without it the gold rate is not read, planned pages are not published and mails that failed are not sent again.')
  if (!settings.BLOB_READ_WRITE_TOKEN) out.push('BLOB_READ_WRITE_TOKEN is not set. Photographs could not be kept.')
  return out
}

/** Gaps that do not stop a deployment. They are said, so that nobody is surprised later. */
export function worthKnowing(settings: Settings): string[] {
  if (settings.VERCEL_ENV !== 'production') return []
  return [
    ...(settings.SMTP_HOST ? [] : ['SMTP_HOST is not set, so the site sends no mail. Requests are stored in the admin, which says that nobody was told.']),
    ...(settings.INDEXNOW_KEY ? [] : ['INDEXNOW_KEY is not set, so Bing hears of changes later.']),
    ...(settings.NEW_DATABASE === 'yes' ? ['NEW_DATABASE is set. Take it away after this deployment.'] : []),
  ]
}
