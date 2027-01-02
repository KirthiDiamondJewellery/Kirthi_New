import { isLocalDatabase } from './liveDatabase'
import { storeOf } from './stores'

type Settings = Record<string, string | undefined>
const main = (version: string) => version.trim().split('.')[0]

/** The one address of the site as a browser writes it: https, small letters, nothing behind the name, and without www, because the site sends www to the bare name. */
const isAddress = (v?: string) => { try { const u = new URL(v ?? ''); return u.protocol === 'https:' && u.origin === v && u.hostname.includes('.') && !u.hostname.startsWith('www.') } catch { return false } }

/** Over a network the database is spoken to in code. The words are those of its address, which pg_dump reads as well. */
const isEncrypted = (url: string) => { try { const q = new URL(url).searchParams; return /^(require|no-verify|verify-ca|verify-full)$/.test(q.get('sslmode') ?? '') || /^(true|1)$/.test(q.get('ssl') ?? '') } catch { return false } }

/** Why a database could not be opened. Most hosts of databases sign for themselves, and then the ending of the address decides. */
export const notReached = (e: Error) => `The database cannot be reached: ${e.message}${/certificate/.test(e.message) ? '. Write ?sslmode=require&uselibpqcompat=true behind its address.' : ''}`

/**
 * What is not ready for a deployment, in words for the person who makes it. Everything is said at once: nobody should
 * have to deploy five times to learn of five gaps. The live site asks for more than a preview, because there each of
 * these gaps would go unnoticed until a customer finds it.
 */
export function notReady(settings: Settings, node: { running: string; pinned: string }): string[] {
  const out: string[] = []
  const live = settings.VERCEL_ENV === 'production'
  if (main(node.running) !== main(node.pinned)) out.push(`This runs on Node ${node.running}, and the site is made for Node ${main(node.pinned)}. Choose ${main(node.pinned)}.x in the host’s settings.`)
  if (!settings.DATABASE_URL) out.push(`DATABASE_URL is not set. Nothing works without a database.${settings.POSTGRES_URL ? ' The host has set POSTGRES_URL, a name that the site does not read. Copy its value into a setting called DATABASE_URL.' : ''}`)
  else if (!isLocalDatabase(settings.DATABASE_URL) && !isEncrypted(settings.DATABASE_URL)) out.push('DATABASE_URL does not ask for an encrypted connection, so names and telephone numbers would be readable on their way to the database. Write ?sslmode=require&uselibpqcompat=true behind the address.')
  if ((settings.PAYLOAD_SECRET ?? '').length < 32) out.push('PAYLOAD_SECRET is missing or shorter than 32 characters. It protects every sign-in, so it has to be long and random.')
  if ((live || settings.NEXT_PUBLIC_SITE_URL) && !isAddress(settings.NEXT_PUBLIC_SITE_URL)) out.push(`NEXT_PUBLIC_SITE_URL has to be the address of the site and nothing more: with https, in small letters, without www and without a slash at the end, such as https://kirthidiamonds.com. It is ${settings.NEXT_PUBLIC_SITE_URL ? `“${settings.NEXT_PUBLIC_SITE_URL}”` : 'not set'}. The sitemap, shared links and e-mails are made from it.`)
  const papers = settings.PAPERS_READ_WRITE_TOKEN
  if (papers && !storeOf(papers)) out.push('PAPERS_READ_WRITE_TOKEN is not the key of a file store. Copy it once more from the settings of the store for papers, or take it away.')
  else if (papers && storeOf(papers) === storeOf(settings.BLOB_READ_WRITE_TOKEN)) out.push('PAPERS_READ_WRITE_TOKEN opens the same store as BLOB_READ_WRITE_TOKEN. That one is open, and signed papers would lie in it. Make a second store with the access “Private”, and put its key here, or take this setting away.')
  if (!live) return out
  if ((settings.CRON_SECRET ?? '').length < 16) out.push('CRON_SECRET is missing or shorter than 16 characters. Without it the gold rate is not read, planned pages are not published and mails that failed are not sent again.')
  if (!settings.BLOB_READ_WRITE_TOKEN) out.push('BLOB_READ_WRITE_TOKEN is not set. Photographs could not be kept.')
  return out
}

/** Online buying needs all four of its settings or none. With only some of them it stays closed, or a form breaks off when a new version goes live, and nobody would know why. */
function halfSet(settings: Settings): string[] {
  const four = { RAZORPAY_KEY_ID: settings.RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET: settings.RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET: settings.RAZORPAY_WEBHOOK_SECRET, NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: settings.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY }
  const open = Object.entries(four).filter(([, v]) => !v?.trim()).map(([name]) => name)
  return open.length && open.length < 4 ? [`Online buying has only some of its four settings. Not set: ${open.join(', ')}. Type in all four, or none.`] : []
}

/** Gaps that do not stop a deployment. They are said, so that nobody is surprised later. */
export function worthKnowing(settings: Settings): string[] {
  const buying = halfSet(settings)
  if (settings.VERCEL_ENV !== 'production') return [...(settings.SMTP_HOST ? ['SMTP_HOST is set for this trial version, so whatever is tried in it is mailed to the house. Take it away for Preview.'] : []), ...buying]
  return [
    ...buying,
    ...(settings.SMTP_HOST ? [] : ['SMTP_HOST is not set, so the site sends no mail. Requests are stored in the admin, which says that nobody was told.']),
    ...(settings.PAPERS_READ_WRITE_TOKEN ? [] : ['PAPERS_READ_WRITE_TOKEN is not set, so the site takes no signed papers. Every story of a client asks for one.']),
    ...(settings.INDEXNOW_KEY ? [] : ['INDEXNOW_KEY is not set, so Bing hears of changes later.']),
    ...(settings.NEW_DATABASE === 'yes' ? ['NEW_DATABASE is set. Take it away after this deployment.'] : []),
  ]
}
