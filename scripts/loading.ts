import pg from 'pg'
import { thisIsForTheLiveSite } from '../src/lib/liveDatabase'

/** What the commands have in common that load something into the admin. Whoever runs them reads sentences. */
type Fault = Error & { code?: string; cause?: Fault }
export const stop = (why: string): never => { console.error(why); process.exit(1) }
export const several = (title: string, lines: string[]) => { if (lines.length) console.log(`\n${title}\n${lines.map((l) => `  ${l}`).join('\n')}`) }

/** Why the database cannot be opened, or nothing. Asked first by itself, because the answer would otherwise stand beneath a page of the program's own words. */
export async function closed(address = process.env.DATABASE_URL ?? ''): Promise<string | undefined> {
  if (!URL.canParse(address) || !process.env.PAYLOAD_SECRET) return 'This machine does not have the settings of the site: DATABASE_URL and PAYLOAD_SECRET.'
  const door = new pg.Client({ connectionString: address, connectionTimeoutMillis: 10_000 })
  return door.connect().then(() => door.end(), (e: Fault) => `The database cannot be reached: ${e.message || e.code}`) as Promise<string | undefined>
}
/** From here on the database of the live site is open to this command too, so it says which one it has before it. */
export function begin() {
  thisIsForTheLiveSite()
  const { hostname, pathname } = new URL(process.env.DATABASE_URL!)
  console.log(`Database: ${pathname.slice(1)} on ${hostname}. This can take a few minutes, and it can be stopped and run again at any time.`)
}
/** What went wrong in the middle, and what to do. `what`: what was being loaded. */
export function stopped(e: unknown, what: string, write: boolean): never {
  const { message, cause } = e as Fault
  let deepest = e as Fault
  while (deepest.cause) deepest = deepest.cause
  if (['42P01', '42703'].includes(deepest.code ?? '')) stop(`The tables of this database do not fit this version of the site. Deploy this version first, then load the ${what}.`)
  // What the database was asked, with all the words of an entry, stands between the two.
  return stop(`${message.startsWith('Failed query') ? 'The database did not answer' : message}${cause ? `: ${deepest.message}` : ''}${write ? '\nWhat was written before this stays. Run the same command again when it is settled: it goes on from there.' : ''}`)
}
