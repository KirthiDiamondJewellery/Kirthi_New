/**
 * pnpm load:pieces <folder>         says what it would do, and writes nothing
 * pnpm load:pieces <folder> write   makes drafts of the pieces in the workbook, with their photographs
 *
 * In the folder lie the filled copy of docs/handbook/first-pieces.xlsx and the photographs. How they are read stands in
 * src/lib/firstPieces.ts. Nothing goes on the site, and what somebody in the house has changed is left alone. What
 * somebody has deleted for good is made again only when it is named behind “write”.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import { readPieces } from '../src/lib/firstPieces'
import { loadPieces } from '../src/lib/loadPieces'
import { begin, closed, several, stop, stopped } from './loading'

const [folder, word, ...again] = process.argv.slice(2), write = word === 'write'
if (!folder || (word && !write)) stop('Say where the workbook lies: pnpm load:pieces <folder>. With “write” after it the pieces are written.')
const number = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** One line that changes while the photographs are sent, where somebody is looking at it. */
const progress = (says: string) => { if (process.stdout.isTTY) process.stdout.write(`\r${says.padEnd(79).slice(0, 79)}\r`) }
const refuse = (mistakes: string[], remarks: string[]) => {
  console.error(`Nothing was loaded. Put this right first, then run the same command again:\n${mistakes.map((m) => `  ${m}`).join('\n')}`)
  several('Worth knowing', remarks)
  process.exit(1)
}

const read = await readPieces(folder, await config).catch((e: Error) => stop(e.message)), why = await closed()
// Whoever has no database yet still hears what is wrong in the workbook.
if (why && read.mistakes.length) refuse(read.mistakes, read.remarks)
if (why) stop(why)
begin()

try {
  const r = await loadPieces(await getPayload({ config }), read, { write, again, tell: (file, n, all) => progress(`Photograph ${n} of ${all}: ${file}`) })
  progress('')
  if (r.mistakes.length) refuse(r.mistakes, r.remarks)
  several('Worth knowing', r.remarks)
  several(write ? 'Made' : 'Would be made', r.made)
  several(write ? 'Renewed' : 'Would be renewed', r.renewed)
  several('Left as it is', r.left.map((l) => `${l.what}: ${l.why.replace(/\.$/, '')}.`))
  several('To do', r.todo)
  several('Still missing, in the words of the admin', r.lacks.map(({ what, publish, buy }) => [what, publish.length && `To publish it: ${publish.join(' ')}`, buy.length && `To sell it online: ${buy.join(' ')}`].filter(Boolean).join('\n      ')))
  several('Made by an earlier run, and not in this workbook. Put into the trash what is not wanted any more', r.over)
  const { made, renewed } = r.photographs, words = renewed.length ? ` New words for ${number(renewed.length, 'photograph')}.` : ''
  console.log(`\n${number(r.made.length, 'piece')} ${write ? 'made' : 'to make'}, ${r.renewed.length} ${write ? 'renewed' : 'to renew'}, ${r.same.length} unchanged, ${r.left.length} left as they are. ${number(made.length, 'photograph')} ${write ? 'uploaded' : 'to upload'}.${words}`)
  if (![r.made, r.renewed, made, renewed].some((l) => l.length)) console.log('There is nothing to write.')
  else console.log(write ? 'What was written is not on the site. The drafts wait under The Boutique, Pieces. Read each one there, add what is missing, and publish it.' : `Nothing was written. To write it: pnpm load:pieces "${folder}" write`)
  process.exit(0)
} catch (e) { progress(''); stopped(e, 'pieces', write) }
