import type { Shelf } from './leftovers'

/**
 * The files of the house lie in two stores. The open one holds what the site shows: whoever has the exact address of a file
 * in it can load it. The locked one holds papers, and gives out nothing without its key. In which of the two a paper lies is
 * seen from its place: in the locked one every place begins with this word. So a paper from the time before there was a lock
 * is found where it is.
 */
export const LOCKED = 'locked'
/** How something is written into the locked store. The host may keep a copy beside the site for a minute, which is the least it knows. */
export const PRIVATE = { access: 'private', cacheControlMaxAge: 60 } as const
const openKey = () => process.env.BLOB_READ_WRITE_TOKEN || null
/** The name of a store stands in its key. */
export const storeOf = (key?: string | null) => key?.match(/^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i)?.[1].toLowerCase()
/** Without this key there is no locked store, and the site takes no signed paper. The key of the open store once more is none. */
export const papersKey = () => { const key = process.env.PAPERS_READ_WRITE_TOKEN; return key && storeOf(key) !== storeOf(openKey()) ? key : null }
/** Without any store files lie in a folder of this computer. */
export const hasStore = (library: Shelf) => Boolean(openKey() ?? (library === 'documents' && papersKey()))

/** A folder of its own for a new file, under a name that nobody can guess. */
export const newFolder = (library: Shelf) => `${library === 'documents' && papersKey() ? `${LOCKED}/` : ''}${crypto.randomUUID()}`
export const isLocked = (library: Shelf, path: string) => library === 'documents' && path.startsWith(`${LOCKED}/`)
/**
 * The key of the store in which a file lies. Given none, the host's own tools would take the key of the open store, so
 * nothing is asked of them without one. A photograph never gets the key for papers, whatever place it names.
 */
export function keyOf(library: Shelf, path: string) {
  const locked = isLocked(library, path), key = locked ? papersKey() : openKey()
  if (!key) throw new Error(`The key of the ${locked ? 'locked' : 'open'} file store is not set.`)
  return key
}

/** What the house hears as long as papers could only go into the open store. */
export const NO_LOCK = 'Signed papers need the locked file store, and that is not set up yet. Keep the paper in the house until whoever looks after the site has set it up.'
const KIND_FIRST = 'Choose the kind of each paper first, then save again. Signed papers stay in the house for now, because the locked file store is not set up yet.'
/** Why a paper of this kind may not even set out for a store, or nothing. */
export const heldBack = (kind: unknown) => (papersKey() || !openKey() || kind === 'Certificate' || kind === 'Other' ? null : kind === 'Consent' ? NO_LOCK : KIND_FIRST)
