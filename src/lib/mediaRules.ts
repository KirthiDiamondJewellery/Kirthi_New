import type { Where } from 'payload'
import { filmThere } from './elsewhere'
import { indiaDate } from './india'

export type MediaLike = {
  id?: number | string
  filename?: string | null
  alt?: string | null
  provenance?: string | null
  source?: string | null
  takenOn?: string | null
  sourceOriginal?: unknown
  aiTool?: string | null
  aiNote?: string | null
  approved?: boolean | null
  approvedBy?: string | null
  approvedOn?: string | null
  mimeType?: string | null
  poster?: unknown
  filmLink?: string | null
  captions?: string | null
  silent?: boolean | null
  nobodySpeaks?: boolean | null
  captionsThere?: boolean | null
  rightsExpire?: string | null
  originalExpires?: string | null
  withheld?: boolean | null
  readyToPublish?: boolean | null
}

const has = (v: unknown) => (typeof v === 'string' ? v.trim().length > 0 : v !== null && v !== undefined)
const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })

/** The last day of a right is still a good day. Days are those of India. */
export const rightsEnded = (m: MediaLike, now = new Date()) => has(m.rightsExpire) && indiaDate(new Date(m.rightsExpire!)) < indiaDate(now)

/** Where a photograph or film comes from. What an original must say even when only a picture made from it is shown. */
export function originProblems(m: MediaLike): string[] {
  const out: string[] = []
  if (m.provenance === 'original') {
    if (!has(m.source)) out.push('Photographer or source is missing.')
    if (!has(m.takenOn)) out.push('The date the photograph or film was made is missing.')
  } else if (m.provenance === 'ai-extended') {
    if (!has(m.sourceOriginal)) out.push('The source original is not linked.')
    if (!has(m.aiTool)) out.push('The tool used is not named.')
    if (!has(m.aiNote)) out.push('The note of what was done is missing.')
    if (!m.approved || !has(m.approvedBy) || !has(m.approvedOn)) out.push('The owner’s approval is not recorded.')
  } else {
    out.push('Provenance is not set.')
  }
  return out
}

/** Details that are missing. Something on the site can never be saved without them. */
export function detailProblems(m: MediaLike): string[] {
  const out = has(m.alt) ? [] : ['Alt text is missing.']
  out.push(...originProblems(m))
  if (m.mimeType?.startsWith('video/') && !has(m.poster)) out.push('Film needs a poster frame.')
  return out
}

/**
 * What is said in a film has to be there for somebody who cannot hear it. It is asked of a film before it goes on the site
 * for the first time. One that was there before this was asked stays, and the first screen names it. Whether an uploaded
 * film has sound is read from the film when it arrives (`silent`). Where that could not be told it counts as having sound.
 */
export function soundProblems(m: MediaLike): string[] {
  if (m.nobodySpeaks) return []
  if (filmThere(m.filmLink)) return m.captionsThere ? [] : ['Nobody has said yet whether this film can be followed without hearing it. Tick “Its captions are on YouTube or Vimeo” or “Nobody speaks in this film”.']
  return m.mimeType?.startsWith('video/') && !m.silent && !has(m.captions) ? ['This film has sound. Add its captions, or tick “Nobody speaks in this film”.'] : []
}

/** The same question for the database, of the films that are on the site all the same: they were there before it was asked. */
export const UNHEARD: Where = { and: [{ readyToPublish: { equals: true } }, { mimeType: { contains: 'video/' } }, { silent: { not_equals: true } }, { nobodySpeaks: { not_equals: true } }, { or: [{ captions: { exists: false } }, { captions: { equals: '' } }] }] }

const closed = (m: MediaLike, now: Date) => [...(m.withheld ? ['It was taken off the site on purpose.'] : []), ...(rightsEnded(m, now) ? [`The right to use it ended on ${longDate(m.rightsExpire!)}.`] : [])]
/**
 * Why a media item cannot appear on a published page. An empty list means it can.
 * There are two kinds of provenance and no third: nothing made from nothing is ever publishable.
 */
export const provenanceProblems = (m: MediaLike, now = new Date()) => [...detailProblems(m), ...closed(m, now)]
/** Why nothing that was made from this original may be shown. Whoever no longer wants to be seen in the one is seen in the other too. */
export const originalProblems = (m: MediaLike, now = new Date()) => [...(m.provenance === 'ai-extended' ? ['It was itself made from another picture.'] : originProblems(m)), ...closed(m, now)]

/** What the library notes down beside a picture for the pages: that nothing stands against it, and until when its original may be used. `spared`: a film that was ready before anybody asked for its words. */
export const standing = (m: MediaLike, original?: MediaLike | null, spared = false) => ({
  readyToPublish: !provenanceProblems(m).length && (spared || !soundProblems(m).length) && !(original && originalProblems(original).length),
  originalExpires: original?.rightsExpire ?? null,
})

/** Asked each time a page is drawn: a right can end, or a picture be taken off the site, long after the page was published. */
export const mayBeShown = (m: MediaLike, now = new Date()) => m.readyToPublish === true && !m.withheld && !rightsEnded(m, now) && !rightsEnded({ rightsExpire: m.originalExpires }, now)
