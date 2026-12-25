import type { CollectionAfterChangeHook, CollectionSlug, Payload, PayloadRequest, Where } from 'payload'
import { savesDraft } from './draftSave'
import { headingOf } from './heading'
import { wasLive } from './live'
import { cutOff } from './timedCall'

type Id = number | string
type Job = { id: number; waitUntil?: string | null; processing?: boolean | null; hasError?: boolean | null; error?: unknown; input?: unknown }
type Planned = { type?: 'publish' | 'unpublish'; doc?: { relationTo: CollectionSlug; value: string }; user?: { value: Id } | null }
const planOf = (job: Job) => (job.input ?? {}) as Planned

const PLAN: Where = { taskSlug: { equals: 'schedulePublish' } }
const FAILED: Where = { hasError: { equals: true } }
const jobs = async (payload: Payload, where: Where[], req?: PayloadRequest) =>
  (await payload.find({ collection: 'payload-jobs', where: { and: [PLAN, ...where] }, sort: 'waitUntil', pagination: false, depth: 0, overrideAccess: true, req })).docs as unknown as Job[]

/**
 * Somebody does today what was planned for Friday: the page is published, or taken down. The plan has then done its work.
 * Left alone, it would put whatever half-written change is waiting on Friday on the site, or take a page down once more
 * that was published again on purpose. Plans that come after a plan for the opposite are another matter, and stay. A plan
 * that is being carried out just now is what publishes here, not a person. A plan that failed is settled as well as soon as
 * somebody does what it was for, or its note would come back with the next draft.
 */
export const plansCarriedOut: CollectionAfterChangeHook = async ({ doc, collection, req }) => {
  const goesOnline = doc._status === 'published'
  if (doc.deletedAt || savesDraft(req, doc._status) || (!goesOnline && !wasLive(req, collection.slug, doc.id))) return doc
  const plans = await jobs(req.payload, [{ completedAt: { exists: false } }, { 'input.doc.relationTo': { equals: collection.slug } }, { 'input.doc.value': { equals: String(doc.id) } }], req)
  const forThis = (p: Job) => (planOf(p).type !== 'unpublish') === goesOnline
  const open = plans.filter((p) => !p.hasError), opposite = open.findIndex((p) => !forThis(p))
  const carriedOut = open.some((p) => p.processing) ? [] : opposite < 0 ? open : open.slice(0, opposite)
  const done = [...plans.filter((p) => p.hasError && forThis(p)), ...carriedOut].map((p) => p.id)
  if (done.length) await req.payload.delete({ collection: 'payload-jobs', where: { id: { in: done } }, req, overrideAccess: true })
  return doc
}

type Doc = Record<string, unknown> & { id: Id }
/** The entries these plans are for: each as it was written last, and whether it is on the site. Read once for each list, however many plans there are. */
async function entriesOf(payload: Payload, all: Job[]) {
  const ids = new Map<CollectionSlug, Set<string>>(), newest = new Map<string, Doc>(), live = new Set<string>()
  const key = ({ relationTo, value }: { relationTo: string; value: Id }) => `${relationTo}:${value}`
  for (const { relationTo, value } of all.flatMap((j) => planOf(j).doc ?? [])) ids.set(relationTo, (ids.get(relationTo) ?? new Set()).add(value))
  for (const [relationTo, these] of ids)
    for (const draft of [true, false])
      for (const d of (await payload.find({ collection: relationTo, where: { id: { in: [...these] } }, draft, pagination: false, depth: 0, overrideAccess: true })).docs as unknown as Doc[])
        if (draft) newest.set(key({ relationTo, value: d.id }), d)
        else if (d._status === 'published') live.add(key({ relationTo, value: d.id }))
  return { newest: (doc: NonNullable<Planned['doc']>) => newest.get(key(doc)) ?? null, onSite: (doc: NonNullable<Planned['doc']>) => live.has(key(doc)) }
}
type Entries = Awaited<ReturnType<typeof entriesOf>>

export type Plan = { id: Id; href: string; title: string; type: 'publish' | 'unpublish' }
const known = (job: Job, entry: Record<string, unknown>): Plan => {
  const { type = 'publish', doc } = planOf(job)
  return { id: job.id, href: `/admin/collections/${doc!.relationTo}/${doc!.value}`, title: headingOf(entry, 'Untitled'), type }
}

/** What will be published or taken down by itself, the next first. `idle` says of a plan why nothing will happen then. */
export async function comingPlans(payload: Payload): Promise<(Plan & { at: string; idle: string | null })[]> {
  const stopped = new Set((await jobs(payload, [cutOff()])).map((job) => job.id))
  const coming = (await jobs(payload, [{ hasError: { not_equals: true } }, { completedAt: { exists: false } }])).filter((job) => !stopped.has(job.id)), entries = await entriesOf(payload, coming)
  // Whether an entry is on the site by then is up to the plan before.
  const out: (Plan & { at: string; idle: string | null })[] = [], byThen = new Map<unknown, boolean>()
  for (const job of coming) {
    const { type, doc } = planOf(job), entry = doc && entries.newest(doc)
    // What lies in the trash, or is gone, cannot be opened from here.
    if (!entry || !job.waitUntil) continue
    const there = byThen.get(entry) ?? entries.onSite(doc)
    byThen.set(entry, type !== 'unpublish')
    out.push({ ...known(job, entry), at: job.waitUntil, idle: type === 'unpublish' && !there ? 'not on the site, so nothing will happen' : null })
  }
  return out
}

/** Plans that failed or were cut off, and still matter, each with the reason that was noted at its time. */
export async function missedPlans(payload: Payload): Promise<(Plan & { reason: string })[]> {
  const failed = await jobs(payload, [{ or: [FAILED, cutOff()] }]), entries = await entriesOf(payload, failed)
  const out: (Plan & { reason: string })[] = []
  for (const job of failed) {
    const entry = stillMissing(entries, job)
    if (!entry) continue
    const said = String((job.error as { message?: string } | null)?.message ?? '')
    out.push({ ...known(job, entry), reason: !job.hasError ? 'It was cut off in the middle, and is begun again within minutes.' : /^Not Found\.?$/i.test(said) ? await notFound(payload, job) : said || 'No reason was noted.' })
  }
  return out
}

/** The entry is there now. So either the person is gone in whose name it would have been done, or the entry lay in the trash. */
async function notFound(payload: Payload, job: Job) {
  const by = planOf(job).user?.value, there = by && (await payload.count({ collection: 'users', where: { id: { equals: by } }, overrideAccess: true })).totalDocs
  return there ? 'It was in the trash at that time. Plan it again.' : 'The account of the person who planned this is gone. Plan it again.'
}

/** The entry of a failed plan, or nothing when the matter is settled: the entry is gone, or it is by now as was planned. */
function stillMissing(entries: Entries, job: Job) {
  const { type, doc } = planOf(job), entry = doc && entries.newest(doc)
  if (!entry) return null
  return (type === 'unpublish' ? !entries.onSite(doc) : entry._status === 'published') ? null : entry
}

/** Failed plans that are settled are forgotten. Returns how many. */
export async function forgetSettled(payload: Payload): Promise<number> {
  const failed = await jobs(payload, [FAILED]), entries = await entriesOf(payload, failed)
  const settled = failed.filter((job) => !stillMissing(entries, job)).map((job) => job.id)
  if (settled.length) await payload.delete({ collection: 'payload-jobs', where: { id: { in: settled } }, overrideAccess: true })
  return settled.length
}
