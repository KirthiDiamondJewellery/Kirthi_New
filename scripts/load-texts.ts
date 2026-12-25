/**
 * pnpm load:texts <folder>         says what it would do, and writes nothing
 * pnpm load:texts <folder> write   puts the prepared pages, policies, articles, questions and dates into the admin as drafts
 *
 * How the files have to look stands in src/lib/preparedTexts.ts. Nothing goes on the site, and what somebody in the house
 * has written or changed is left alone.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import { loadTexts, readTexts } from '../src/lib/preparedTexts'

const [folder, word] = process.argv.slice(2), write = word === 'write'
if (!folder || (word && !write)) { console.error('Say where the texts lie: pnpm load:texts <folder>. With “write” after it they are written.'); process.exit(1) }
try {
  const r = await loadTexts(await getPayload({ config }), await readTexts(folder), { write })
  const several = (title: string, lines: string[]) => { if (lines.length) console.log(`\n${title}\n${lines.map((l) => `  ${l}`).join('\n')}`) }
  several(write ? 'Made' : 'Would be made', r.made)
  several(write ? 'Renewed' : 'Would be renewed', r.renewed)
  several('Left as it is', r.left.map((l) => `${l.what}: ${l.why.replace(/\.$/, '')}.`))
  several('Before it can be published', r.waits.map((w) => `${w.what}\n${w.for.map((f) => `      ${f}`).join('\n')}`))
  console.log(`\n${r.made.length} ${write ? 'made' : 'to make'}, ${r.renewed.length} ${write ? 'renewed' : 'to renew'}, ${r.same.length} unchanged, ${r.left.length} left as they are.`)
  console.log(write ? 'Everything is a draft: nothing is on the site.' : `Nothing was written. To write it: pnpm load:texts ${folder} write`)
  process.exit(0)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
