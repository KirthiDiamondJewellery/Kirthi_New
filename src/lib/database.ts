import type { postgresAdapter } from '@payloadcms/db-postgres'
import { DrizzleQueryError } from '@payloadcms/db-postgres/drizzle'
import { onlyIfOurs } from './liveDatabase'

type Pool = Parameters<typeof postgresAdapter>[0]['pool']
type Client = Parameters<NonNullable<Pool['onConnect']>>[0] & { release?: (close?: boolean) => void }

/**
 * How long the site waits for a database that has fallen silent. Then the visitor is told so, and not only when the host
 * gives up after minutes. A build, a script or a change of the tables takes the time it needs.
 */
const PATIENCE = process.env.NEXT_RUNTIME && process.env.NEXT_PHASE !== 'phase-production-build' ? 5_000 : undefined

/**
 * A question that was not answered in time still blocks its connection. Nobody gives that back when it was the first of a
 * transaction, so after five of them the site would have none left. It is given back and closed here, and whoever holds it
 * hears at once that it is gone, instead of waiting a second time.
 */
function dropWhenSilent(client: Client) {
  const ask = client.query.bind(client) as (...question: unknown[]) => unknown
  const query = (...question: unknown[]) => {
    const answer = ask(...question)
    if (answer instanceof Promise) answer.catch((e: Error) => { if (e.message === 'Query read timeout') { client.release?.(true); client.release = () => {} } })
    return answer
  }
  Object.assign(client, { query })
}

export const pool = (): Pool => ({
  connectionString: process.env.DATABASE_URL || '',
  // Few connections for each running copy: on serverless hosting many copies share one database.
  max: Number(process.env.DATABASE_POOL_MAX || 5),
  connectionTimeoutMillis: PATIENCE ?? 30_000, query_timeout: PATIENCE,
  onConnect: async (client) => { dropWhenSilent(client); await onlyIfOurs(client) },
})

/**
 * A question that fails repeats all that was to be written, a customer's name or a colleague's password, in its text and
 * in a list beside it. From there it would go into the host's log, whoever writes the line. So it is left out right where
 * the error is made, and so is most of a long question, which would hide the cause behind it.
 */
Object.defineProperty(DrizzleQueryError.prototype, 'params', { configurable: true, set(this: Error) { this.message = this.message.split('\nparams: ')[0].slice(0, 500) } })
