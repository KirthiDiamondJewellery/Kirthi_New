import { sql } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

/**
 * Two people can save the same thing at the same moment. Each would start from what was there before, and what the first
 * has done would be overlooked by the second. So whoever comes second waits here until the first has stored everything,
 * and only then looks. The database lets the next one in by itself, however a save ends.
 */
export async function oneAtATime(req: PayloadRequest, ...things: string[]) {
  const step = req.payload.db.sessions?.[String(await req.transactionID)]?.db as { execute: (q: unknown) => Promise<unknown> } | undefined
  // Several are always taken in the same order, so that no two people wait for each other.
  if (things.length) await step?.execute(sql`SELECT pg_advisory_xact_lock(hashtext(thing)) FROM unnest(${sql.param(things.sort())}::text[]) AS thing`)
}
