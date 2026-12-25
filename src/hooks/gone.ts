import type { CollectionBeforeValidateHook, CollectionSlug, Field, GlobalBeforeValidateHook, PayloadRequest } from 'payload'
import { type Box, eachBox, idOf, type Id, type Row } from '@/lib/eachBox'

const pointsTo = (f: Box) => ((f.type === 'upload' || f.type === 'relationship') && typeof f.relationTo === 'string' ? (f.relationTo as CollectionSlug) : null)

/**
 * The sections of a page lie in one column of its row (see `db` in payload.config.ts), so the database does not know what
 * they point to. For every other box it empties what named an entry that has been deleted; here that is done at the next
 * save, and when an earlier version is brought back. Otherwise a picture that nobody can see any more would count as
 * there, and a page would be published with a hole in it. What only lies in the trash is not gone.
 */
async function forgetTheGone(req: PayloadRequest, fields: Field[], data: Row) {
  const named = new Map<CollectionSlug, Set<Id>>()
  eachBox(fields, data, (f, holder, inSection) => {
    const to = inSection ? pointsTo(f) : null
    if (to) for (const v of [holder[f.name]].flat()) { const id = idOf(v); if (id !== null) named.set(to, (named.get(to) ?? new Set()).add(id)) }
  })
  const there = new Map<CollectionSlug, Set<string>>()
  for (const [collection, ids] of named) {
    // Asked of the tables themselves: no rule of the entry has to be run to know that it is there.
    const { docs } = await req.payload.db.find({ collection, where: { id: { in: [...ids] } }, select: { createdAt: true }, pagination: false, req })
    there.set(collection, new Set(docs.map((d) => String(d.id))))
  }
  if ([...named].every(([collection, ids]) => there.get(collection)!.size === ids.size)) return
  eachBox(fields, data, (f, holder, inSection) => {
    const known = inSection ? there.get(pointsTo(f) as CollectionSlug) : undefined, v = holder[f.name]
    if (!known) return
    const stays = (x: unknown) => { const id = idOf(x); return id === null || known.has(String(id)) }
    if (Array.isArray(v)) holder[f.name] = v.filter(stays)
    else if (!stays(v)) holder[f.name] = null
  })
}

export const withoutTheGone: CollectionBeforeValidateHook = async ({ data, collection, req }) => { if (data) await forgetTheGone(req, collection.fields, data as Row); return data }
export const withoutTheGoneInSettings: GlobalBeforeValidateHook = async ({ data, global, req }) => { if (data) await forgetTheGone(req, global.fields, data as Row); return data }
