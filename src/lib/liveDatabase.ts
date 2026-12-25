/** Tables are altered on the fly only in a database on this very machine. Every other one changes by migration. */
export function isLocalDatabase(url?: string): boolean {
  try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url ?? '').hostname) } catch { return false }
}

/**
 * Why a deployment may not touch the database it was given, or null when it may.
 * The live site leaves a mark in its database. Whoever finds the mark and is not the live site has the wrong address.
 */
export function refusal({ stage, live, empty, isNew }: { stage?: string; live: boolean; empty: boolean; isNew: boolean }): string | null {
  if (live && stage !== 'production') return 'This is the live database, and this is not the live site. Give it a database of its own: in the host’s settings, DATABASE_URL has a separate value for Preview.'
  if (empty && stage === 'production' && !isNew) return 'This database is empty. If the site already has content, the address in DATABASE_URL is wrong. If the site is new, set NEW_DATABASE=yes for this one deployment and remove it afterwards.'
  return null
}
