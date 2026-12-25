/**
 * pnpm load:texts <folder>         says what it would do, and writes nothing
 * pnpm load:texts <folder> write   puts the prepared pages, boutiques, policies, articles, questions, dates and techniques into the admin
 *
 * How the files have to look stands in src/lib/preparedFiles.ts. Nothing goes on the site, and what somebody in the house
 * has written or changed is left alone. What somebody has deleted for good is made again only when it is named behind “write”.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import pg from 'pg'
import { thisIsForTheLiveSite } from '../src/lib/liveDatabase'
import { readTexts } from '../src/lib/preparedFiles'
import { loadTexts } from '../src/lib/preparedTexts'

type Fault = Error & { code?: string; cause?: Fault }
const stop = (why: string): never => { console.error(why); process.exit(1) }
const [folder, word, ...again] = process.argv.slice(2), write = word === 'write', address = process.env.DATABASE_URL ?? ''
if (!folder || (word && !write)) stop('Say where the texts lie: pnpm load:texts <folder>. With “write” after it they are written.')
const texts = await readTexts(folder, await config).catch((e: Error) => stop(e.message))
if (!URL.canParse(address) || !process.env.PAYLOAD_SECRET) stop('This machine does not have the settings of the site: DATABASE_URL and PAYLOAD_SECRET.')
// Asked first by itself, because the answer would otherwise stand beneath a page of the program's own words.
const door = new pg.Client({ connectionString: address, connectionTimeoutMillis: 10_000 })
await door.connect().then(() => door.end(), (e: Fault) => stop(`The database cannot be reached: ${e.message || e.code}`))
thisIsForTheLiveSite()
const { hostname, pathname } = new URL(address)
console.log(`Database: ${pathname.slice(1)} on ${hostname}. This can take a few minutes, and it can be stopped and run again at any time.`)

try {
  const r = await loadTexts(await getPayload({ config }), texts, { write, again })
  const several = (title: string, lines: string[]) => { if (lines.length) console.log(`\n${title}\n${lines.map((l) => `  ${l}`).join('\n')}`) }
  several(write ? 'Made' : 'Would be made', r.made)
  several(write ? 'Renewed' : 'Would be renewed', r.renewed)
  several('Left as it is', r.left.map((l) => `${l.what}: ${l.why.replace(/\.$/, '')}.`))
  several('Before it is published', r.waits.map((w) => `${w.what}\n${w.for.map((f) => `      ${f}`).join('\n')}`))
  several('Made by an earlier run, and not in this folder. Put into the trash what is not wanted any more', r.over)
  console.log(`\n${r.made.length} ${write ? 'made' : 'to make'}, ${r.renewed.length} ${write ? 'renewed' : 'to renew'}, ${r.same.length} unchanged, ${r.left.length} left as they are.`)
  console.log(write ? 'What was made or renewed is not on the site: it waits as a draft. Dates and techniques have no drafts, and are written only while no page of the site shows their list.' : `Nothing was written. To write it: pnpm load:texts "${folder}" write`)
  process.exit(0)
} catch (e) {
  const { message, cause } = e as Fault
  let deepest = e as Fault
  while (deepest.cause) deepest = deepest.cause
  if (['42P01', '42703'].includes(deepest.code ?? '')) stop('The tables of this database do not fit this version of the site. Deploy this version first, then load the texts.')
  // What the database was asked, with all the words of an entry, stands between the two.
  stop(`${message.startsWith('Failed query') ? 'The database did not answer' : message}${cause ? `: ${deepest.message}` : ''}${write ? '\nWhat was written before this stays. Run the same command again when it is settled: it goes on from there.' : ''}`)
}
