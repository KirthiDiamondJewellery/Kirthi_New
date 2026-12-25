import type { CollectionAfterChangeHook, CollectionSlug, Payload, PayloadRequest, Where } from 'payload'
import { savesDraft } from './draftSave'
import { headingOf } from './heading'
import { cutOff } from './timedCall'

type Id = number | string
type Job = { id: number; waitUntil?: string | null; processing?: boolean | null; hasError?: boolean | null; error?: unknown; input?: unknown }
type Planned = { type?: 'publish' | 'unpublish'; doc?: { relationTo: CollectionSlug; value: string } }
const planOf = (job: Job) => (job.input ?? {}) as Planned

const PLAN: Where = { taskSlug: { equals: 'schedulePublish' } }
const FAILED: Where = { hasError: { equals: true } }
const jobs = async (payload: Payload, where: Where[], req?: PayloadRequest) =>
  (await payload.find({ collection: 'payload-jobs', where: { and: [PLAN, ...where] }, sort: 'waitUntil', pagination: false, depth: 0, overrideAccess: true, req })).docs as unknown as Job[]

/**
 * Somebody publishes today what was planned for Friday. The plan has then done its work: left alone, it would put
 * whatever half-written change is waiting on Friday on the site. Plans that come after a day on which the entry is taken
 * down are another matter, and stay. A plan that is being carried out just now is what publishes here, not a person.
 * A plan that failed is settled as soon as somebody does what it was for. It is forgotten then, or its note would come
 * back with the next draft, or when a page that was taken down in the end is published again.
 */
export const plansCarriedOut: CollectionAfterChangeHook = async ({ doc, collection, req }) => {
  if (doc.deletedAt || savesDraft(req, doc._status)) return doc
  const goesOnline = doc._status === 'published'
  const plans = await jobs(req.payload, [{ completedAt: { exists: false } }, { 'input.doc.relationTo': { equals: collection.slug } }, { 'input.doc.value': { equals: String(doc.id) } }], req)
  const open = plans.filter((p) => !p.hasError), down = open.findIndex((p) => planOf(p).type === 'unpublish')
  const failed = plans.filter((p) => p.hasError && (planOf(p).type === 'unpublish') !== goesOnline)
  const settled = failed.length && (goesOnline || !(await onSite(req.payload, { relationTo: collection.slug as CollectionSlug, value: String(doc.id) }, req))) ? failed : []
  const carriedOut = !goesOnline || open.some((p) => p.processing) ? [] : down < 0 ? open : open.slice(0, down)
  const done = [...settled, ...carriedOut].map((p) => p.id)
  if (done.length) await req.payload.delete({ collection: 'payload-jobs', where: { id: { in: done } }, req, overrideAccess: true })
  return doc
}

const newest = async (payload: Payload, { relationTo, value }: NonNullable<Planned['doc']>) => (await payload.findByID({ collection: relationTo, id: value, depth: 0, draft: true, overrideAccess: true, disableErrors: true })) as Record<string, unknown> | null
const onSite = async (payload: Payload, { relationTo, value }: NonNullable<Planned['doc']>, req?: PayloadRequest) => ((await payload.findByID({ collection: relationTo, id: value, depth: 0, overrideAccess: true, disableErrors: true, req })) as Record<string, unknown> | null)?._status === 'published'

export type Plan = { id: Id; href: string; title: string; type: 'publish' | 'unpublish' }
const known = (job: Job, entry: Record<string, unknown>): Plan => {
  const { type = 'publish', doc } = planOf(job)
  return { id: job.id, href: `/admin/collections/${doc!.relationTo}/${doc!.value}`, title: headingOf(entry, 'Untitled'), type }
}

/** What will be published or taken down by itself, the next first. `idle` says of a plan why nothing will happen then. */
export async function comingPlans(payload: Payload): Promise<(Plan & { at: string; idle: string | null })[]> {
  const out: (Plan & { at: string; idle: string | null })[] = [], goesOnline = new Set<string>()
  const stopped = new Set((await jobs(payload, [cutOff()])).map((job) => job.id))
  for (const job of await jobs(payload, [{ hasError: { not_equals: true } }, { completedAt: { exists: false } }])) {
    const { type, doc } = planOf(job)
    if (!doc || !job.waitUntil || stopped.has(job.id)) continue
    const entry = await newest(payload, doc), key = `${doc.relationTo}:${doc.value}`
    // What lies in the trash, or is gone, cannot be opened from here.
    if (!entry) continue
    const there = goesOnline.has(key) || (await onSite(payload, doc))
    if (type !== 'unpublish') goesOnline.add(key)
    out.push({ ...known(job, entry), at: job.waitUntil, idle: type === 'unpublish' && !there ? 'not on the site, so nothing will happen' : null })
  }
  return out
}

/** Plans that failed or were cut off, and still matter, each with the reason that was noted at its time. */
export async function missedPlans(payload: Payload): Promise<(Plan & { reason: string })[]> {
  const out: (Plan & { reason: string })[] = []
  for (const job of await jobs(payload, [{ or: [FAILED, cutOff()] }])) {
    const entry = await stillMissing(payload, job)
    if (!entry) continue
    const said = String((job.error as { message?: string } | null)?.message ?? '')
    // The entry is there, so what was not found is the person in whose name it would have been done.
    out.push({ ...known(job, entry), reason: !job.hasError ? 'It was cut off in the middle, and is begun again within minutes.' : /^Not Found\.?$/i.test(said) ? 'The account of the person who planned this is gone. Plan it again.' : said || 'No reason was noted.' })
  }
  return out
}

/** The entry of a failed plan, or nothing when the matter is settled: the entry is gone, or it is by now as was planned. */
async function stillMissing(payload: Payload, job: Job) {
  const { type, doc } = planOf(job)
  const entry = doc ? await newest(payload, doc) : null
  if (!entry) return null
  return (type === 'unpublish' ? !(await onSite(payload, doc!)) : entry._status === 'published') ? null : entry
}

/** Failed plans that are settled are forgotten. Returns how many. */
export async function forgetSettled(payload: Payload): Promise<number> {
  const settled: number[] = []
  for (const job of await jobs(payload, [FAILED])) if (!(await stillMissing(payload, job))) settled.push(job.id)
  if (settled.length) await payload.delete({ collection: 'payload-jobs', where: { id: { in: settled } }, overrideAccess: true })
  return settled.length
}
