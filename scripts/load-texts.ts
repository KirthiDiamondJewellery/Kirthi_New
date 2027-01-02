/**
 * pnpm load:texts <folder>         says what it would do, and writes nothing
 * pnpm load:texts <folder> write   puts the prepared pages, boutiques, policies, articles, questions, dates and techniques into the admin
 *
 * How the files have to look stands in src/lib/preparedFiles.ts. Nothing goes on the site, and what somebody in the house
 * has written or changed is left alone. What somebody has deleted for good is made again only when it is named behind “write”.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import { readTexts } from '../src/lib/preparedFiles'
import { loadTexts } from '../src/lib/preparedTexts'
import { begin, closed, several, stop, stopped } from './loading'

const [folder, word, ...again] = process.argv.slice(2), write = word === 'write'
if (!folder || (word && !write)) stop('Say where the texts lie: pnpm load:texts <folder>. With “write” after it they are written.')
const texts = await readTexts(folder, await config).catch((e: Error) => stop(e.message))
const why = await closed()
if (why) stop(why)
begin()

try {
  const r = await loadTexts(await getPayload({ config }), texts, { write, again })
  several(write ? 'Made' : 'Would be made', r.made)
  several(write ? 'Renewed' : 'Would be renewed', r.renewed)
  several('Left as it is', r.left.map((l) => `${l.what}: ${l.why.replace(/\.$/, '')}.`))
  several('Before it is published', r.waits.map((w) => `${w.what}\n${w.for.map((f) => `      ${f}`).join('\n')}`))
  several('Made by an earlier run, and not in this folder. Put into the trash what is not wanted any more', r.over)
  console.log(`\n${r.made.length} ${write ? 'made' : 'to make'}, ${r.renewed.length} ${write ? 'renewed' : 'to renew'}, ${r.same.length} unchanged, ${r.left.length} left as they are.`)
  console.log(write ? 'What was made or renewed is not on the site: it waits as a draft. Dates and techniques have no drafts, and are written only while no page of the site shows their list.' : `Nothing was written. To write it: pnpm load:texts "${folder}" write`)
  process.exit(0)
} catch (e) { stopped(e, 'texts', write) }
