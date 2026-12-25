/** The host gives every deployment an address of its own beneath this name. Nobody else can have one there. */
export const trialAddress = (site: string) => new URL(site).hostname.endsWith('.vercel.app')

/**
 * What a deployment calls itself: before the move the trial address, afterwards the house's own, although it still waits at
 * an address of the host. It stands in robots.txt. A preview has no such line: it is closed to every reader, has a database
 * of its own with nothing in it, and says nothing about the site that is to go live.
 */
export async function ownAddress(base: string) {
  const r = await fetch(base + '/robots.txt', { redirect: 'manual' }), robots = r.ok ? await r.text() : ''
  if (r.status === 401 || r.status === 403 || (r.status >= 300 && r.status < 400)) throw new Error(`${base} is locked by the host (${r.status}). Its key belongs in VERCEL_AUTOMATION_BYPASS_SECRET: at the host, the project’s Settings, Deployment Protection, “Protection Bypass for Automation”.`)
  if (!r.ok) throw new Error(`${base} does not answer as the site does: /robots.txt says ${r.status}.`)
  const named = robots.match(/^Sitemap:\s*(https?:\/\/[^/\s]+)\/sitemap\.xml\s*$/im)?.[1]
  if (!named) throw new Error(`${base} is a preview: its robots.txt turns every reader away. Check the deployment that waits to go live instead (docs/runbook.md, “Every later deployment”).`)
  return named
}
