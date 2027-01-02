import type { CollectionSlug, Field, Payload, PayloadRequest, Where } from 'payload'
import { pathOf, PREFIX } from './addresses'
import { collectUploads, type Library } from './collectUploads'
import { eachBox, type Id, type Row } from './eachBox'
import { kindOf } from './fileKinds'
import { LOOKED_IN } from './lookedIn'
import { mayBeShown } from './mediaRules'
import { dayOf, type Notice } from './notices'

/** Lists whose entries have no page of their own. Visitors see them where a page shows them. */
export const PAGELESS = ['media', 'people', 'authors', 'timeline', 'techniques', 'testimonials', 'faqs']

/** What the note beside a box says as long as the site does nothing with it (NOT_YET in src/fields/index.ts). */
const NOT_YET = /\bnot (yet )?(shown|used)/i
/** Boxes that are for staff in every list. */
const OURS = ['publishedSlug', 'blockName']

/** Whether visitors see what stands in this box while the entry is on the site. The rest is what eachBox says of the box. */
export function visitorsSee(list: string, box: string, holder: Row, section: Row | undefined, path: string, notes: string): boolean {
  const { kept = [] } = LOOKED_IN[list]
  if (kept === true || kept.some((k) => path === k || path.startsWith(`${k}.`)) || OURS.includes(box) || section?.hidden) return false
  // A notice is there on its days alone.
  if (list === 'announcements') return dayOf(holder as Notice, new Date()) === 'now'
  // The title of a film is told to search engines, that of a photograph to nobody.
  if (list === 'media' && box === 'title') return kindOf('media', String(holder.mimeType)) === 'film'
  // The frame of an embed stays empty, but its address and its title are in the page.
  return section?.blockType === 'embed' || !NOT_YET.test(notes)
}

/**
 * Says for a photograph, a person of the house, a quote or a question at which addresses visitors see it just now. Read
 * from what is published, so a draft, a hidden section and a box that no page shows do not count. A portrait is seen
 * where the person is, a poster frame where the film is, and whoever is in an original also in what was made from it.
 */
export async function shownAt(payload: Payload, req: PayloadRequest): Promise<(list: string, id: Id) => string[]> {
  // For each of them where it stands: an address, or another entry without a page.
  const by = new Map<string, Set<string>>()
  const read = (list: string, entry: unknown, from: string) => {
    const { fields } = [...payload.config.collections, ...payload.config.globals].find((c) => c.slug === list)!
    const note = (what: string) => by.set(what, (by.get(what) ?? new Set()).add(from))
    eachBox(fields, entry as Row, (box, holder, section, path, notes) => {
      const to = box.type === 'richText' ? 'media' : 'relationTo' in box ? String(box.relationTo) : ''
      if (!PAGELESS.includes(to) || !visitorsSee(list, box.name, holder, section, path, notes)) return
      for (const id of collectUploads([box as Field], holder, to as Library)) note(`${to} ${id}`)
      // The sections for the people, the dates and the techniques of the house show all of them, unless some were chosen.
      if (section?.blockType === to && section.mode !== 'manual') note(`${to} *`)
    })
  }
  const all = async (list: string, where?: Where) => (await payload.find({ collection: list as CollectionSlug, where, depth: 0, limit: 0, pagination: false, overrideAccess: true, req })).docs as unknown as (Row & { id: Id })[]
  const published = { _status: { equals: 'published' } }

  for (const list of Object.keys(PREFIX)) for (const d of await all(list, published)) read(list, d, pathOf(list, d) ?? '/')
  for (const slug of ['home', 'site-settings', 'navigation'] as const) read(slug, await payload.findGlobal({ slug, depth: 0, overrideAccess: true, req }), '/')
  for (const list of ['people', 'authors', 'timeline', 'techniques', 'testimonials']) for (const d of await all(list)) read(list, d, `${list} ${d.id}`)
  for (const d of await all('faqs', published)) read('faqs', d, `faqs ${d.id}`)
  for (const d of await all('media', { or: [{ poster: { exists: true } }, { sourceOriginal: { exists: true } }] })) if (mayBeShown(d)) read('media', d, `media ${d.id}`)

  const from = (what: string, seen = new Set<string>(), out = new Set<string>()): Set<string> => {
    if (seen.has(what)) return out
    seen.add(what)
    for (const at of [...(by.get(what) ?? []), ...(by.get(what.replace(/ .*/, ' *')) ?? [])]) if (at.startsWith('/')) out.add(at); else from(at, seen, out)
    return out
  }
  return (list, id) => [...from(`${list} ${id}`)]
}
