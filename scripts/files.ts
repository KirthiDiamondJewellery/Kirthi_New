/**
 * pnpm keep:files <folder>    fetches every photograph, film and paper from both stores into a folder on this computer
 * pnpm bring:files <folder>   puts the files that the database names, and its store does not have, back from the folder
 *
 * Both can be run again: what is there already is left alone. Neither deletes or overwrites anything in a store.
 */
import 'dotenv/config'
import { openAsBlob } from 'node:fs'
import { mkdir, readdir, rename, stat, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { BlobNotFoundError, head, list, put } from '@vercel/blob'
import pg from 'pg'
import { notReached } from '../src/lib/deployment'
import { isLocked, keyOf, LOCKED, papersKey, PRIVATE } from '../src/lib/stores'

const [verb, given] = process.argv.slice(2), token = process.env.BLOB_READ_WRITE_TOKEN
const failed: string[] = [], lost: string[] = []
/** A few at a time. One file that fails does not stop the others. */
async function each<T>(all: T[], nameOf: (one: T) => string, work: (one: T) => Promise<void>) {
  const queue = [...all]
  await Promise.all(Array.from({ length: 6 }, async () => { for (let one = queue.shift(); one; one = queue.shift()) await work(one).catch((e: Error) => { failed.push(`${nameOf(one!)}: ${e.message}`) }) }))
}
const count = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`

/** Everything one store has. What it had before and has no longer is named, if the folder still has it. */
async function keepOf(folder: string, name: string, token: string, isPart: (place: string) => boolean, headers: HeadersInit = {}) {
  const inStore = new Set<string>()
  let fetched = 0, cursor: string | undefined
  do {
    const page = await list({ token, cursor, limit: 1000 })
    await each(page.blobs, (b) => b.pathname, async (b) => {
      const to = path.join(folder, b.pathname)
      if (!to.startsWith(folder + path.sep)) throw new Error('This name leads out of the folder.')
      inStore.add(to)
      const here = await stat(to).catch(() => null)
      if (here?.size === b.size && here.mtime >= b.uploadedAt) return
      // With the time behind it, nobody on the way gives out an older file of the same name.
      const answer = await fetch(`${b.url}?${b.uploadedAt.getTime()}`, { headers }), data = Buffer.from(await answer.arrayBuffer())
      if (!answer.ok || data.length !== b.size) throw new Error(`The store answered ${answer.status} and ${data.length} of ${b.size} bytes.`)
      await mkdir(path.dirname(to), { recursive: true })
      await writeFile(`${to}.part`, data)
      await rename(`${to}.part`, to)
      await utimes(to, b.uploadedAt, b.uploadedAt)
      fetched++
    })
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  console.log(`The ${name} store has ${count(inStore.size)}. ${fetched} of them ${fetched === 1 ? 'was' : 'were'} fetched now, the others were here already.`)
  const gone = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name)).filter((f) => isPart(path.relative(folder, f)) && !inStore.has(f) && !failed.length)
  if (gone.length) console.log(`These lie in the folder and no longer in the store. Where somebody asked for theirs to be deleted, delete it here too:\n${gone.map((f) => `- ${path.relative(folder, f)}`).join('\n')}`)
}

async function keep(folder: string) {
  const papers = papersKey(), locked = (place: string) => place.startsWith(`${LOCKED}${path.sep}`)
  await keepOf(folder, 'open', token!, (place) => !locked(place))
  // The key of the locked store lies on no other way than to that store.
  if (papers) await keepOf(folder, 'locked', papers, locked, { Authorization: `Bearer ${papers}` })
  else console.log('PAPERS_READ_WRITE_TOKEN is not set here. If the house has a locked store for papers, this copy is without them.')
}

type Entry = Record<string, string | null>
/** Where the files of an entry lie in the store, and of what kind they are: the file itself, and the smaller sizes of a photograph. */
const filesOf = (e: Entry) => ['', ...Object.keys(e).flatMap((k) => k.match(/^(sizes_.+_)filename$/)?.[1] ?? [])]
  .filter((size) => e[`${size}filename`]).map((size) => ({ place: [e.prefix, e._objectkey, e[`${size}filename`]].filter(Boolean).join('/'), type: e[`${size}mime_type`] ?? undefined }))

async function bring(folder: string) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15_000 })
  await db.connect().catch((e: Error) => { throw new Error(notReached(e)) })
  let brought = 0, already = 0
  try {
    // Nothing is written into the database, whichever it is.
    await db.query('BEGIN READ ONLY')
    const all = []
    for (const library of ['media', 'documents'] as const) all.push(...((await db.query(`SELECT * FROM ${library}`)).rows as Entry[]).flatMap(filesOf).map((f) => ({ ...f, library })))
    await each(all, (f) => f.place, async ({ library, place, type }) => {
      const token = keyOf(library, place)
      if (await head(place, { token }).catch((e) => { if (e instanceof BlobNotFoundError) return null; throw e })) { already++; return }
      const from = path.join(folder, place)
      if (!(await stat(from).catch(() => null))) { lost.push(place); return }
      await put(place, await openAsBlob(from), { ...(isLocked(library, place) ? PRIVATE : { access: 'public' }), token, contentType: type, addRandomSuffix: false })
      brought++
    })
  } finally { await db.end() }
  console.log(`${count(brought)} brought back. ${already} ${already === 1 ? 'was' : 'were'} in their store already.`)
}

async function main() {
  if (!given) throw new Error(`Say which folder: pnpm ${verb}:files <folder>`)
  if (!token) throw new Error('BLOB_READ_WRITE_TOKEN is not set. It is the key of the store.')
  const folder = path.resolve(given)
  if (`${folder}${path.sep}`.startsWith(process.cwd() + path.sep)) throw new Error('Choose a folder outside this one. The repository is public, and papers of customers would lie in it.')
  await mkdir(folder, { recursive: true, mode: 0o700 })
  await (verb === 'keep' ? keep : bring)(folder)
  const wrong = [
    ...(lost.length ? ['The database names these, and they are neither in their store nor in the folder:', ...lost.sort().map((f) => `- ${f}`)] : []),
    ...(failed.length ? [`${count(failed.length)} could not be copied. Run the command again for ${failed.length === 1 ? 'it' : 'them'}:`, ...failed.map((f) => `- ${f}`)] : []),
  ]
  if (wrong.length) throw new Error(wrong.join('\n'))
}
main().catch((e: Error) => { console.error(e.message); process.exitCode = 1 })
