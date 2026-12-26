import { BlobError, BlobNotFoundError, BlobServiceNotAvailable, BlobServiceRateLimited, BlobUnknownError, head, put } from '@vercel/blob'
import { LOCKED, papersKey, PRIVATE } from './stores'

/** The live site leaves a mark in the store of its files too: this small file, beside the folders of the photographs. */
export const STORE_MARK = 'this-is-the-store-of-the-live-site.txt'
const WORDS = 'The photographs, films and papers of the live site lie here. A preview needs a store of its own.'
/** The store has nothing against the question, it only does not answer at the moment. */
const isAway = (e: unknown) => !(e instanceof BlobError) || e instanceof BlobServiceNotAvailable || e instanceof BlobServiceRateLimited || e instanceof BlobUnknownError

/**
 * Why a deployment may not use this store, or a remark that does not stop it, or nothing. The host connects a store to
 * every kind of deployment unless it is told otherwise, and a preview would then delete and overwrite the photographs of
 * the live site. The live site finds out here whether the store takes its files: a private one does not.
 */
export async function lookAtStore(stage: string | undefined, token: string): Promise<{ refused?: string; note?: string }> {
  // A store that is away is asked three times, not for minutes.
  process.env.VERCEL_BLOB_RETRIES ||= '2'
  try {
    if (stage === 'production') {
      await put(STORE_MARK, WORDS, { access: 'public', token, contentType: 'text/plain; charset=utf-8', addRandomSuffix: false, allowOverwrite: true })
      return {}
    }
    await head(STORE_MARK, { token })
    return { refused: 'This is the file store of the live site, and this is not the live site. A photograph that is deleted or exchanged here would be gone there too. In the host’s project, connect the store of the live site to Production alone, and make a second one for Preview.' }
  } catch (e) {
    if (e instanceof BlobNotFoundError) return {}
    const why = (e as Error).message
    if (stage !== 'production') return { refused: `The file store does not say whether it belongs to the live site: ${why} Give Preview a store of its own, or none, or try again in a few minutes.` }
    return isAway(e) ? { note: `The file store does not answer at the moment: ${why} Photographs cannot be shown or uploaded until it does.` } : { refused: `The file store does not take the files of the site: ${why} It has to be a public store, and BLOB_READ_WRITE_TOKEN its key.` }
  }
}

const THEIRS = 'This is the store for papers of the live site, and this is not the live site. In the host’s project, connect that store to Production alone, and make a second one for Preview, or none. On a computer, take PAPERS_READ_WRITE_TOKEN out of the file .env.'
const isTheirs = (token: string, abortSignal: AbortSignal) => head(`${LOCKED}/${STORE_MARK}`, { token, abortSignal }).then(() => true, (e) => { if (e instanceof BlobNotFoundError) return false; throw e })
/** All of it together has a limit. A store that takes a question and never answers would hold a deployment, or the start of the site, for a quarter of an hour. */
async function within<T>(patience: number, ask: (abortSignal: AbortSignal) => Promise<T>) {
  process.env.VERCEL_BLOB_RETRIES ||= '2'
  const waiting = new AbortController(), limit = setTimeout(() => waiting.abort(), patience)
  try { return await ask(waiting.signal) } catch (e) { throw waiting.signal.aborted ? new Error(`it has not answered for ${patience / 1000} seconds.`) : e } finally { clearTimeout(limit) }
}

/**
 * Why a deployment may not keep papers in this store, or nothing. It writes a small file there and asks for it twice: with the
 * key it has to be given out, and without it refused. A store that does not say so clearly is not used either, because
 * nobody would notice later that signed papers lie open. The live site leaves its mark here as well, and no other site
 * may use a store that has it.
 */
export async function lookAtLock(stage: string | undefined, token: string, patience = 30_000): Promise<string | null> {
  const live = stage === 'production', words = 'Papers of the house lie here, behind a lock. This file is how each deployment finds out that the lock holds.'
  try {
    return await within(patience, async (abortSignal) => {
      if (!live && (await isTheirs(token, abortSignal))) return THEIRS
      const { url } = await put(`${LOCKED}/${live ? STORE_MARK : 'a-look-at-the-lock.txt'}`, words, { ...PRIVATE, token, contentType: 'text/plain; charset=utf-8', addRandomSuffix: false, allowOverwrite: true, abortSignal })
      const ask = (headers: HeadersInit) => fetch(`${url}?cache=0`, { cache: 'no-store', headers, signal: abortSignal })
      const without = await ask({}), withKey = await ask({ Authorization: `Bearer ${token}` })
      if (without.ok) return 'The store for papers is not locked: it gave out a file to somebody without its key. Make a new store with the access “Private”, and put its key into PAPERS_READ_WRITE_TOKEN. What a store is cannot be changed later.'
      if ([401, 403, 404].includes(without.status) && withKey.ok && (await withKey.text()) === words) return null
      throw new Error(`It answered ${without.status} without its key, and ${withKey.status} with it.`)
    })
  } catch (e) {
    const why = (e as Error).message
    return e instanceof BlobError && !isAway(e) ? `The store for papers does not take them: ${why} It has to be a private store, and PAPERS_READ_WRITE_TOKEN its key.`
      : `The store for papers does not say clearly whether it is locked: ${why} Try again in a few minutes. Without PAPERS_READ_WRITE_TOKEN the site can be deployed too, and then takes no signed papers.`
  }
}

/**
 * Asked when the site begins its work somewhere else than at the host, where a deployment has looked before. Whoever keeps a
 * copy of the files has the keys of the live site on a computer, and a site started there would read and delete its papers.
 * A build or a script touches no file.
 */
export async function onlyOurPapers(patience = 15_000) {
  const token = papersKey(), atWork = process.env.NEXT_RUNTIME && process.env.NEXT_PHASE !== 'phase-production-build'
  if (!token || !atWork || ['production', 'preview'].includes(process.env.VERCEL_ENV ?? '')) return
  const theirs = await within(patience, (abortSignal) => isTheirs(token, abortSignal)).catch((e: Error) => { throw new Error(`The store for papers does not say whether it belongs to the live site: ${e.message} Take PAPERS_READ_WRITE_TOKEN out of the file .env, or try again in a few minutes.`) })
  if (theirs) throw new Error(THEIRS)
}
