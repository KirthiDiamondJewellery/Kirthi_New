import { BlobError, BlobNotFoundError, BlobRequestAbortedError, BlobServiceNotAvailable, BlobServiceRateLimited, BlobUnknownError, head, put } from '@vercel/blob'
import { isForTheLiveSite, type Owner } from './liveDatabase'

/** The live site leaves a mark in the store of its files too: this small file, beside the folders of the photographs. */
export const STORE_MARK = 'this-is-the-store-of-the-live-site.txt'
const WORDS = 'The photographs, films and papers of the live site lie here. A preview needs a store of its own.'
const NOT_YOURS = 'This is the file store of the live site, and this is not the live site. A photograph that is deleted or exchanged here would be gone there too. In the host’s project, connect the store of the live site to Production alone, and make a second one for Preview. On your own machine, take BLOB_READ_WRITE_TOKEN out of the file .env: without it the files lie in a folder there.'
/** The store has nothing against the question, it only does not answer at the moment. */
const isAway = (e: unknown) => !(e instanceof BlobError) || [BlobServiceNotAvailable, BlobServiceRateLimited, BlobUnknownError, BlobRequestAbortedError].some((kind) => e instanceof kind)

/**
 * Why a deployment may not use this store, or a remark that does not stop it, or nothing. The host connects a store to
 * every kind of deployment unless it is told otherwise, and a preview would then delete and overwrite the photographs of
 * the live site. The live site finds out here whether the store takes its files: a private one does not.
 */
export async function lookAtStore(stage: string | undefined, token: string, patience = 15_000): Promise<{ refused?: string; note?: string; why?: string }> {
  // A store that is away is asked three times, not for minutes. One that takes the question and says nothing would hold
  // the start of the site, or the deployment, for a quarter of an hour, so all of it together has a limit.
  process.env.VERCEL_BLOB_RETRIES ||= '2'
  const waiting = new AbortController(), limit = setTimeout(() => waiting.abort(), patience), abortSignal = waiting.signal
  try {
    if (stage === 'production') {
      await put(STORE_MARK, WORDS, { access: 'public', token, contentType: 'text/plain; charset=utf-8', addRandomSuffix: false, allowOverwrite: true, abortSignal })
      return {}
    }
    await head(STORE_MARK, { token, abortSignal })
    return { refused: NOT_YOURS }
  } catch (e) {
    if (e instanceof BlobNotFoundError) return {}
    const why = e instanceof BlobRequestAbortedError ? `it has not answered for ${patience / 1000} seconds.` : (e as Error).message.replace(/\.?$/, '.')
    if (stage !== 'production') return { refused: `The file store does not say whether it belongs to the live site: ${why} ${stage ? 'Give Preview a store of its own, or none' : 'Take BLOB_READ_WRITE_TOKEN out of the file .env'}, or try again in a few minutes.`, why }
    return isAway(e) ? { note: `The file store does not answer at the moment: ${why} Photographs cannot be shown or uploaded until it does.` } : { refused: `The file store does not take the files of the site: ${why} It has to be a public store, and BLOB_READ_WRITE_TOKEN its key.` }
  } finally { clearTimeout(limit) }
}

/**
 * Why a program on somebody's machine may not send files for this database, or nothing. The store has to belong to the same
 * site as the database: otherwise a trial would write among the files of the live site, or the live site would lack them.
 */
export async function storeFor(owner: Owner): Promise<string | undefined> {
  const token = process.env.BLOB_READ_WRITE_TOKEN, live = owner === 'live', KEY = 'Write the one of the live store into the file .env as BLOB_READ_WRITE_TOKEN'
  if (!token) return live ? `This is the live database, and this machine has no key to the file store of the live site. The photographs would lie in a folder here, and the site would not have them. ${KEY}, for this command alone.` : undefined
  const { refused, why } = await lookAtStore(undefined, token)
  if (!live || refused === NOT_YOURS) return live ? undefined : refused
  return why ? `The file store does not say whether it belongs to the live site: ${why} Look whether its key is right, or try again in a few minutes.` : `This is the live database, and the file store is not that of the live site. ${KEY}. If it is that one, deploy this version of the site first: then the store carries its mark.`
}

/** Asked when the site begins its work somewhere else than at the host: there a deployment has looked at the store before. A build or a script touches no file. */
export async function onlyOurStore() {
  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (!token || process.env.VERCEL_ENV === 'preview' || isForTheLiveSite()) return
  const { refused } = await lookAtStore(undefined, token)
  if (refused) throw new Error(refused)
}
