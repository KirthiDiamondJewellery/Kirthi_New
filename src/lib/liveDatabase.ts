/** Tables are altered on the fly only in a database on this very machine. Every other one changes by migration. */
export function isLocalDatabase(url?: string): boolean {
  try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url ?? '').hostname) } catch { return false }
}

type Asks = { query: (sql: string) => Promise<{ rows: Record<string, unknown>[] }> }
/** Whose database it is: of the live site, a copy of that one which has not been cleaned, or of nobody in particular. */
export type Owner = 'live' | 'copy' | null

/**
 * Which server, which database on it and which table this is. A copy made with pg_dump has another table at the least: a
 * host may make all its servers from one picture, and then the first two are the same. Empty where the server does not say.
 */
const itself = (db: Asks) => db.query(`SELECT concat_ws('/', system_identifier, (SELECT oid FROM pg_database WHERE datname = current_database()), to_regclass('payload_migrations')::oid) AS id FROM pg_control_system()`).then((r) => String(r.rows[0].id), () => '')
const read = async (db: Asks) => (await db.query(`SELECT to_regclass('payload_migrations') IS NULL AS empty, obj_description(to_regclass('payload_migrations')) AS mark`)).rows[0] as { empty: boolean; mark: string | null }

/**
 * The live site leaves a mark in its database: a remark on the table of its migrations, which says "live" and which
 * table that is. A copy takes the remark along, and the name in it is then not its own.
 */
export async function whose(db: Asks): Promise<{ empty: boolean; owner: Owner }> {
  const { empty, mark } = await read(db)
  const [word, id] = (mark ?? '').split(' ')
  if (word !== 'live') return { empty, owner: null }
  // Where one of the two names is missing it is taken for the live one, which nobody may touch.
  const own = await itself(db)
  return { empty, owner: id && own && id !== own ? 'copy' : 'live' }
}
/** Only the live site calls this, when it is deployed and with every timed call: its host may move the database to another server. */
export async function markAsLive(db: Asks) {
  const { mark } = await read(db), now = `live ${await itself(db)}`.trim()
  if (mark === now) return
  // A database that was never the live one may come from a trial, and there online buying opens whatever is missing. Here the owner opens it.
  if (!mark) await db.query('UPDATE selling SET "on" = false')
  await db.query(`COMMENT ON TABLE payload_migrations IS '${now}'`)
}

/**
 * Supabase gives out the tables of a database over the net by itself, to whoever has the public key of the project. It
 * calls this the Data API, and the site does not use it. The three roles behind it lose every right here, to the tables
 * that are there and to those that come later, so that the door is shut although nobody has switched it off. A server
 * without these roles stays as it is. Takes no lock on a table, so visitors notice nothing.
 */
export async function shutSecondDoor(db: Asks, roles = ['anon', 'authenticated', 'service_role']) {
  const { who } = (await db.query(`SELECT string_agg(quote_ident(rolname), ', ') AS who FROM pg_roles WHERE rolname IN (${roles.map((r) => `'${r}'`).join()})`)).rows[0]
  if (!who) return
  for (const what of ['TABLES', 'SEQUENCES', 'FUNCTIONS']) await db.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ${what} FROM ${who}`)
  // Only what is ours: something that another program has put there may not be touched, and would stop all the rest.
  await db.query(`DO $$ DECLARE ours text; BEGIN
    FOR ours IN SELECT oid::regclass FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relowner = current_user::regrole AND relkind IN ('r', 'p', 'v', 'm', 'S')
    LOOP EXECUTE 'REVOKE ALL ON ' || ours || ' FROM ${who}'; END LOOP; END $$`)
}

/**
 * Why a deployment, or a program on somebody's machine, may not touch the database it was given, or null when it may.
 * Whoever finds the mark and is not the live site has the wrong address.
 */
export function refusal({ stage, owner, empty = false, isNew = false }: { stage?: string; owner: Owner; empty?: boolean; isNew?: boolean }): string | null {
  if (stage !== 'production' && owner === 'live') return 'This is the live database, and this is not the live site. Give it a database of its own: in the host’s settings, DATABASE_URL has a separate value for Preview, and on your own machine it stands in the file .env. Only “pnpm owner:link”, “pnpm load:addresses”, “pnpm load:texts” and “pnpm load:pieces” work on the live database from elsewhere.'
  if (stage !== 'production' && owner === 'copy') return 'This is a copy of the live database, and it still holds customers. Take them out first with “pnpm clean:copy”. docs/runbook.md says how, under Backups.'
  if (empty && stage === 'production' && !isNew) return 'This database is empty. If the site already has content, the address in DATABASE_URL is wrong. If the site is new, set NEW_DATABASE=yes for this one deployment and remove it afterwards.'
  return null
}

let allowed = false
/** For the few commands that are made to be run against the live site from elsewhere. They say so before they open the database. */
export const thisIsForTheLiveSite = () => { allowed = true }
export const isForTheLiveSite = () => allowed || process.env.VERCEL_ENV === 'production'
/** Asked over every new connection, before anything else, so that nothing gets round it: neither "pnpm dev" nor "payload migrate". */
export async function onlyIfOurs(db: Asks) {
  if (isForTheLiveSite()) return
  const why = refusal({ stage: process.env.VERCEL_ENV, owner: (await whose(db)).owner })
  if (why) throw new Error(why)
}
