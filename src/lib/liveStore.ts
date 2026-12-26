import { BlobError, BlobNotFoundError, BlobServiceNotAvailable, BlobServiceRateLimited, BlobUnknownError, head, put } from '@vercel/blob'
import { LOCKED, PRIVATE } from './stores'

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

/**
 * Why a deployment may not keep papers in this store, or nothing. It writes a small file there and asks for it twice: with the
 * key it has to be given out, and without it refused. A store that does not say so clearly is not used either, because
 * nobody would notice later that signed papers lie open. The live site leaves its mark here as well, and no other site
 * may use a store that has it.
 */
export async function lookAtLock(stage: string | undefined, token: string): Promise<string | null> {
  process.env.VERCEL_BLOB_RETRIES ||= '2'
  const live = stage === 'production', mark = `${LOCKED}/${STORE_MARK}`, words = 'Papers of the house lie here, behind a lock. This file is how each deployment finds out that the lock holds.'
  try {
    if (!live && (await head(mark, { token }).catch((e) => { if (e instanceof BlobNotFoundError) return null; throw e }))) return 'This is the store for papers of the live site, and this is not the live site. In the host’s project, connect that store to Production alone, and make a second one for Preview, or none.'
    const { url } = await put(live ? mark : `${LOCKED}/a-look-at-the-lock.txt`, words, { ...PRIVATE, token, contentType: 'text/plain; charset=utf-8', addRandomSuffix: false, allowOverwrite: true })
    const ask = (headers: HeadersInit) => fetch(`${url}?cache=0`, { cache: 'no-store', headers, signal: AbortSignal.timeout(20_000) })
    const without = await ask({}), withKey = await ask({ Authorization: `Bearer ${token}` })
    if (without.ok) return 'The store for papers is not locked: it gave out a file to somebody without its key. Make a new store with the access “Private”, and put its key into PAPERS_READ_WRITE_TOKEN. What a store is cannot be changed later.'
    if ([401, 403, 404].includes(without.status) && withKey.ok && (await withKey.text()) === words) return null
    throw new Error(`It answered ${without.status} without its key, and ${withKey.status} with it.`)
  } catch (e) {
    const why = (e as Error).message
    return e instanceof BlobError && !isAway(e) ? `The store for papers does not take them: ${why} It has to be a private store, and PAPERS_READ_WRITE_TOKEN its key.`
      : `The store for papers does not say clearly whether it is locked: ${why} Try again in a few minutes. Without PAPERS_READ_WRITE_TOKEN the site can be deployed too, and then takes no signed papers.`
  }
}
