import { type CollectionSlug, Forbidden, type GlobalSlug, type PayloadHandler, type PayloadRequest, type SanitizedCollectionConfig, type SanitizedGlobalConfig } from 'payload'
import { isEditorOrOwner } from '@/access'
import { write } from '@/hooks/audit'
import { pathOf } from './addresses'
import { readable } from './contact'
import { eachBox, type Id, type Row } from './eachBox'
import { headingOf } from './heading'
import { dayInWords, momentInWords, nightOf } from './india'
import type { Complaint, Order, Site } from './orders/contract'
import { goesFrom, keepUnpaidDays } from './orders/rules'
import { madePages } from './selling'
import type { Told } from './lookAnswer'
import { LOOKED_IN } from './lookedIn'
import { type Finder, finder, type Sought, understood } from './lookFor'
import { type Hit, lookInto, NOBODYS, TECHNICAL } from './lookInto'
import { mayBeShown } from './mediaRules'
import { placeOf } from './placeOf'
import { PAGELESS, shownAt, visitorsSee } from './shownAt'
import { siteOrigin } from './site'
import { maySpeak } from './testimonials'
import { andList, oneLine } from './text'

/** A box that holds some of what was typed: what it is called, the words, and whether visitors see them now. */
export type Place = { name: string; text: string; seen: boolean }
/**
 * What was found, as the page shows it: `about` tells it apart from others of the same name, `sure` is that it was found
 * by the number or the address of whoever it is about, and `mentions` that they only stand in what may be the entry of
 * somebody else. `careful` says what to look at before it is ticked, `open` are the addresses where everybody can see the
 * entry now, `seen` whether the person stands in what they see there, and `says` its line in the answer to the person.
 */
export type Entry = Told & { id: Id; title: string; href: string; about: string | null; sure: boolean; mentions: boolean; careful: string | null; places: Place[]; more: number; seen: boolean; open: string[]; notes: string[] }
/** `count` entries of a list, of which `closed` are for the owner alone, and `rest` are neither shown nor spoken for in the answer. */
export type Found = { list: string; name: string; href: string; count: number; closed: number; rest: number; entries: Entry[] }
export type Look = { lists: Found[]; contact: string | null }

type Config = SanitizedCollectionConfig | SanitizedGlobalConfig
type Doc = Row & { id: Id }
/** An entry as it is on the site, as it was saved last, or as it once was. */
type State = { doc: Row; live?: boolean; old?: boolean; href: string; note?: string }
/** What the settings say: which pages they make, and how long something is kept. */
type House = Pick<Site, 's' | 'house' | 'now'>
type Shown = (list: string, id: Id) => Promise<string[]>

const STAFF = 'Only staff can see it.'
const WORDS = ['text', 'textarea', 'email', 'richText', 'json', 'code']
const wordsIn = (v: unknown): string[] => (typeof v === 'string' ? (TECHNICAL.test(v) ? [] : [v]) : v && typeof v === 'object' ? Object.values(v).flatMap(wordsIn) : [])

/** The words themselves when they are few, else those around what was found. */
function passage(text: string, f: Finder, length = 160): string {
  const all = oneLine(text), at = new RegExp(f.any).exec(all)?.index ?? 0, space = all.indexOf(' ', Math.max(0, at - length / 3))
  if (all.length <= length) return all
  const from = at < length / 3 ? 0 : space < 0 || space > at ? at : space + 1, end = all.lastIndexOf(' ', from + length)
  const to = from + length >= all.length ? all.length : end > at ? end : from + length
  return `${from ? '…' : ''}${all.slice(from, to)}${to < all.length ? '…' : ''}`
}

/** The boxes of an entry in which some of it stands, the most telling first, and what of it they hold together. `mine` is what those hold that show whose entry it is, and `ours` are those that visitors never see and that the answer has no words of its own for. */
function placesIn(list: string, { fields, admin }: Config, { doc, live = false }: State, f: Finder, made: string[] = []): { places: Place[]; bits: number; mine: number; ours: string[]; at: string[] } {
  const { skip = [], own, holds, beside, on = [], at } = LOOKED_IN[list], whose = own?.(doc), held: { place: Place; bits: number; mine: boolean; ours: boolean; at?: string }[] = []
  eachBox(fields, doc, (box, holder, section, path, notes) => {
    const value = holder[box.name]
    if (!WORDS.includes(box.type) || NOBODYS.includes(box.name) || skip.includes(path.split('.')[0])) return
    // The address visitors last knew is nearly always the one that stands above it.
    if (box.name === 'publishedSlug' && value === holder.slug) return
    const texts = typeof value === 'string' && !section ? [value] : wordsIn(value), bits = texts.map(f.bits)
    if (!bits.some(Boolean)) return
    const page = on.find(([boxes]) => boxes.test(path))?.[1], open = visitorsSee(list, box.name, holder, section, path, notes) && (!page || made.includes(page))
    held.push({ at: live && open ? (page ?? at) : undefined, bits: bits.reduce((a, b) => a | b), mine: whose?.includes(path) ?? true, ours: !open && !(path in { ...holds, ...beside }), place: { name: placeOf(fields, doc, path), text: passage(texts[bits.indexOf(Math.max(...bits))], f), seen: live && open } })
  }, undefined, '', typeof admin?.description === 'string' ? admin.description : '')
  const together = (some: typeof held) => some.reduce((all, h) => all | h.bits, 0)
  return { places: held.sort((a, b) => b.bits - a.bits).map((h) => h.place), bits: together(held), mine: together(held.filter((h) => h.mine)), ours: held.flatMap((h) => (h.ours ? h.place.name : [])), at: [...new Set(held.flatMap((h) => h.at ?? []))] }
}

/** Where everybody can see an entry that is on the site, or what is to be said instead. A setting and an old address are no page: they are seen there only when what was found is. */
async function reach(list: string, doc: Row, seen: boolean, at: string[], shown: Shown): Promise<{ open: string[]; note?: string }> {
  const { kept, note } = LOOKED_IN[list], own = pathOf(list, doc)
  if (kept === true) return { open: [], note: note?.(doc) }
  if (list === 'redirects') return { open: seen ? [String(doc.from)] : [] }
  if (!PAGELESS.includes(list)) return { open: own ? [own] : seen ? (at.length ? at : ['/']) : [] }
  if (list === 'media' && !mayBeShown(doc)) return { open: [], note: `${doc.withheld ? 'It was taken off the site.' : 'It may not be shown at present.'} ${STAFF}` }
  if (list === 'testimonials' && !maySpeak(doc)) return { open: [], note: `It may not be shown yet. ${STAFF}` }
  const open = [...(LOOKED_IN[list].at ? [LOOKED_IN[list].at] : []), ...(await shown(list, doc.id as Id))]
  return open.length ? { open } : { open, note: list === 'media' ? 'No page shows it, but whoever has the address of its file can open it.' : `No page shows it. ${STAFF}` }
}

/**
 * What is held of somebody in one entry. `first` is the entry as it is on the site, and else as it was saved last, `waits`
 * whether they stand in a change to it that is not published yet, `older` in how many earlier versions they stand
 * besides, `ours` what only staff see of it, `under` where they stand when it may not be theirs, and `goes` when it is deleted, as “on 5 January 2027”.
 */
type Held = { state: State; first: State; title: string; seen: boolean; ours: string[]; under: string | null; open: string[]; waits: boolean; older: number; goes: string | null }

const CHANGE = 'that is not published yet'
const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== '')
const within = (doc: Row, path: string) => path.split('.').reduce<unknown>((v, box) => (v as Row | null | undefined)?.[box], doc)
const sentence = (words: string) => `${words[0].toUpperCase()}${words.slice(1)}.`
/** A bride may allow her initials alone, so her name can stand where that of a guest or a photographer would. Nobody but the house knows. */
const PERHAPS_THEIRS = ' [If it is about them, add its title, its address and what we keep with it.]'
/** The boxes in which somebody stands, by name, but no more than three. */
const quoted = (names: string[]) => andList([...names.slice(0, 3).map((name) => `“${name}”`), ...(names.length > 3 ? [names.length === 4 ? 'one more box' : `${names.length - 3} more boxes`] : [])])
/** In how many earlier versions they stand, the one in which they were found among them. */
const versions = ({ state, older }: Held) => { const n = older + Number(Boolean(state.old)); return n ? [n === 1 ? 'an earlier version' : `${n} earlier versions`] : [] }

/** An entry that only mentions somebody, in what visitors do not see: what does, a note, a change that waits or an earlier version. */
function mention(what: string, under: string, held: Held): string {
  const { state, waits } = held, [earlier] = versions(held)
  const it = state.old ? `${earlier} of ${what}` : state.live ? `a note with ${what}${under && `, ${under}`}` : `a change to ${what} ${CHANGE}`
  const also = state.old ? [] : [...(state.live && waits ? [`a change to it ${CHANGE}`] : []), ...(earlier ? [`${earlier} of it`] : [])]
  return `${sentence(also.length ? `${it}, and ${andList(also)}` : it)} Only our staff can see ${also.length || (state.old && held.older) ? 'them' : 'it'}.`
}

/**
 * The line for the answer to the person. An entry that is theirs is told with where everybody can see it and with all
 * that belongs to it, wherever in it they stand. Of one that only mentions them it is told what does.
 */
function line(list: string, held: Held): string {
  const { state, first, title, seen, ours, open, waits, goes } = held, { as, yours = as, holds, beside, theirs, kept } = LOOKED_IN[list], { doc } = theirs ? first : state
  // The moment, and not only the day: somebody can send two requests in one day.
  const what = (held.under ? as : yours).replace('{title}', () => title).replace('{day}', () => momentInWords(String(doc.createdAt)))
  const under = ours.length && kept !== true && state === first ? `under ${quoted(ours)}` : ''
  const own = theirs && held.under ? PERHAPS_THEIRS : ''
  if (kept !== true && (!theirs || held.under) && !seen && (first.live || state.old)) return mention(what, under, held) + own
  const named = (boxes: Record<string, string> = {}) => (held.under ? [] : [...new Set(Object.entries(boxes).filter(([path]) => filled(within(doc, path))).map(([, said]) => said))])
  const of = named(holds), more = [...named(beside), ...(under ? [`what stands ${under}`] : []), ...(waits ? [`a change ${CHANGE}`] : []), ...versions(held).map((v) => `${v} of it`)]
  const all = open.length ? of : [...of, ...more], told = sentence(`${what}${held.under ? ` that mentions you, under ${held.under}` : ''}${all.length ? `, with ${andList(all)}` : ''}`)
  const seenBy = open.length ? ` Everybody can see it at ${andList(open.map((path) => siteOrigin() + path))}.` : kept === true ? '' : list === 'media' ? ' No page shows it.' : ' Only our staff can see it.'
  return `${told}${seenBy}${open.length && more.length ? ` With it we keep ${andList(more)}, which no page shows.` : ''}${goes ? ` We delete it ${goes}.` : ''}${own}`
}

/** When an entry is deleted by the site itself, as far as it can be said. What a sale leaves behind stays as long as the tax law asks for it. */
function deleted(list: string, doc: Row, { s, now }: House): string | null {
  const on = (day: Date | null) => day && `on ${dayInWords(day.toISOString())}`
  if (list === 'enquiries') return s.enquiryMonths ? `${s.enquiryMonths} months after our last contact about it` : null
  if (list === 'complaints') return doc.order ? 'together with the order it is about' : (on(goesFrom(doc as unknown as Complaint, s, now)) ?? '3 years after it is settled')
  if (list !== 'orders') return null
  const o = doc as unknown as Order, paid = Boolean(o.number || o.paymentId || o.state === 'sold')
  if (!paid) return on(goesFrom(o, s, now)) ?? `${keepUnpaidDays(s, now)} days after it has ended, if nothing is paid for it`
  return ['paid', 'making', 'sent', 'awaiting'].includes(o.state) ? 'seven full tax years after the sale, because the tax law asks for its papers so long' : `${on(goesFrom(o, s, now))}, when the tax law no longer asks for its papers`
}

/** What an entry is called: by its title, and where it has none that headingOf knows, such as an old address, by what its list takes for one. */
function called(list: string, config: Config, doc: Row): string {
  if ('label' in config && typeof config.label === 'string') return config.label
  const { useAsTitle = 'id' } = config.admin as { useAsTitle?: string }
  return String((doc.filename ? doc.title || doc.filename : list === 'enquiries' ? doc.rightName || doc.name : null) || headingOf(doc, String(doc[useAsTitle] || doc.id)))
}

/** One entry, told by the first of its states that holds what was typed. */
async function told(list: string, config: Config, id: Id, states: State[], hit: Hit, f: Finder, most: number, shown: Shown, site: House): Promise<Entry> {
  const pages = madePages(site.house, site.s), read = states.map((state) => ({ state, ...placesIn(list, config, state, f, pages) })), [first] = states
  const { state, places, ours, mine, at } = read.find((r) => f.enough(r.bits)) ?? { state: { ...first, note: 'It stands in a part of it that cannot be shown here.' }, places: [], ours: [], mine: 0, at: [] as string[] }
  const { doc } = state, seen = places.some((p) => p.seen), { open, note } = first.live ? await reach(list, first.doc, seen, at, shown) : { open: [] as string[], note: undefined }
  const { as, yours = as, own, person = [] } = LOOKED_IN[list], under = own && !(person.length ? f.enough(mine) : mine) ? quoted([...new Set(places.map((p) => p.name))]) || 'a box that cannot be shown here' : null, another = person.length > 0 && !under && !f.named(mine)
  const day = doc.doNotUse && doc.goesOn ? String(doc.goesOn) : null, goes = day && nightOf(day), when = goes ? `on ${dayInWords(goes)}` : doc.doNotUse ? null : deleted(list, doc, site), change = Boolean(first.live) && states.some((s) => !s.live && !s.old), waits = change && hit.last
  // The last version is the entry as it was saved last, and beneath a change that waits there is one for what is on the site.
  const same = Number(hit.last) + Number(Boolean(state.old) || (change && f.enough(hit.now))), older = first.doc.deletedAt && !state.old ? 0 : Math.max(0, hit.times - same)
  return {
    id, title: called(list, config, doc), href: state.href, sure: own ? f.sure(mine) && !another : f.sure(hit.now | hit.then), mentions: Boolean(under), places: places.slice(0, most), more: Math.max(0, places.length - most), seen, open, goes: Boolean(when), once: !yours.includes('{'),
    about: list === 'enquiries' ? `Sent on ${momentInWords(String(doc.createdAt))} with the number ${readable(String(doc.phone))}.${doc.rightPhone ? ` The right number is ${readable(String(doc.rightPhone))}.` : ''}`
      : list === 'orders' ? `Made on ${momentInWords(String(doc.placedAt ?? doc.createdAt))} for ${doc.buyerName || 'somebody whose name is not entered'}${doc.phoneClean ? ` with the number ${readable(`+${doc.phoneClean}`)}` : ''}.`
      : list === 'complaints' ? `Received on ${momentInWords(String(doc.receivedAt ?? doc.createdAt))} from ${doc.name}.` : null,
    careful: under ? `What you typed stands only under ${under}, so this may be about somebody else. Do not delete it for this person alone.` : another ? 'The name is not the one you typed. A family can share a number or an address, so make sure before you tick this.' : null,
    notes: [
      state.note && (open.length ? state.note : `${state.note} ${STAFF}`),
      doc.doNotUse ? (goes ? `It is not used any more, and is deleted for good on ${dayInWords(goes)}.` : `It is not used any more. ${day ? `It should have been deleted on ${dayInWords(day)}, and that did not work. The site tries again every night.` : 'No day is set on which it is deleted.'}`) : null,
      note,
      waits && state.live ? 'It also stands in a change that is not published yet.' : null,
      older ? `It stands in ${older === 1 ? '1 earlier version' : `${older} earlier versions`} too.` : null,
    ].filter((n) => typeof n === 'string'),
    says: line(list, { state, first, title: called(list, config, LOOKED_IN[list].theirs ? first.doc : doc), seen, ours, under, open, waits, older, goes: when }), name: under || another ? undefined : (person.map((box) => doc[box]).find(Boolean) as string | undefined),
  }
}

/** Looks into every list for somebody. What stands on the page is read with the rights of whoever asks, and what they may not open is only counted. */
export async function lookFor(req: PayloadRequest, sought: Sought, most = { entries: 50, places: 6 }): Promise<Look> {
  const { payload } = req, f = finder(sought), found = await lookInto(payload, f), lists: Found[] = []
  let at: ReturnType<typeof shownAt> | undefined
  // One question after the other, like all of it.
  const s = await payload.findGlobal({ slug: 'selling', depth: 0, overrideAccess: true, req }), house = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true, req }), site = { s, house, now: new Date() }
  const shown: Shown = async (list, id) => (await (at ??= shownAt(payload, req)))(list, id)
  const once = (updatedAt: unknown) => `Only in an earlier version, of ${momentInWords(String(updatedAt))}.`

  for (const [list, hits] of Object.keys(LOOKED_IN).flatMap((l) => (found.has(l) ? [[l, found.get(l)!] as const] : []))) {
    const setting = payload.config.globals.find((g) => g.slug === list)
    if (setting) {
      const [hit] = hits.values(), href = `/admin/globals/${list}`, asked = { slug: list as GlobalSlug, depth: 0, overrideAccess: false, disableErrors: true, req }
      const doc = (await payload.findGlobal(asked)) as unknown as Row | null, states: State[] = doc ? [{ doc, live: true, href }] : []
      if (doc && hit.version && !f.enough(hit.now)) for (const v of (await payload.findGlobalVersions({ ...asked, where: { id: { equals: hit.version } } })).docs) states.push({ doc: v.version as unknown as Row, old: true, href: `${href}/versions/${v.id}`, note: once(v.updatedAt) })
      lists.push({ list, name: String(setting.label), href, count: 1, closed: doc ? 0 : 1, rest: 0, entries: doc ? [await told(list, setting, list, states, hit, f, most.places, shown, site)] : [] })
      continue
    }
    const { config } = payload.collections[list as CollectionSlug], href = `/admin/collections/${list}`, drafts = Boolean(config.versions?.drafts)
    const asked = { collection: list as CollectionSlug, depth: 0, limit: 0, pagination: false, trash: true, overrideAccess: false, disableErrors: true, req }
    const read = async (ids: Id[], more: object = {}) => new Map(((await payload.find({ ...asked, where: { id: { in: ids } }, ...more })).docs as unknown as Doc[]).map((d) => [d.id, d]))
    const sure = (id: Id) => Number(f.sure(hits.get(id)!.now | hits.get(id)!.then))
    // Those that are surely this person come first, then the newest.
    const ids = [...hits.keys()].sort((a, b) => sure(b) - sure(a) || Number(b) - Number(a))
    // The rule is asked before the entries: a colleague can stand in more lines of the record than one question to the database takes.
    const rule = await config.access.read({ req }), some = typeof rule === 'object' ? await read(ids, { select: { createdAt: true } }) : null, may = rule === true ? ids : ids.filter((id) => some?.has(id))
    const first = may.slice(0, most.entries), stored = await read(first), here = first.filter((id) => stored.has(id)), newest = drafts ? await read(here, { draft: true }) : new Map<Id, Doc>()
    const states = new Map(here.map((id): [Id, State[]] => {
      const doc = stored.get(id)!, trash = doc.deletedAt ? `In the trash since ${dayInWords(String(doc.deletedAt))}.` : undefined, own = `${href}/${trash ? 'trash/' : ''}${id}`
      // Where nothing waits, what was saved last is what is on the site.
      const published = !drafts || doc._status === 'published', last = newest.get(id), draft = last?._status === 'draft' ? last : undefined, waits = published ? 'It stands in a change that is not published yet.' : 'It is a draft.'
      return [id, [...(published || !draft ? [{ doc, live: published && !trash, href: own, note: trash }] : []), ...(draft ? [{ doc: draft, href: own, note: trash ?? waits }] : [])]]
    }))
    const gone = here.filter((id) => hits.get(id)!.version && !states.get(id)!.some((s) => f.enough(placesIn(list, config, s, f).bits)))
    if (gone.length) for (const v of (await payload.findVersions({ ...asked, where: { id: { in: gone.map((id) => hits.get(id)!.version!) } } })).docs as unknown as { id: Id; parent: Id; updatedAt: string; version: Row }[]) {
      const [now] = states.get(v.parent)!
      states.get(v.parent)!.push({ doc: v.version, old: true, href: `${now.href}/versions/${v.id}`, note: [now.note, once(v.updatedAt)].filter(Boolean).join(' ') })
    }
    const entries: Entry[] = []
    for (const id of here) entries.push(await told(list, config, id, states.get(id)!, hits.get(id)!, f, most.places, shown, site))
    lists.push({ list, name: String(config.labels.plural), href, count: ids.length, closed: ids.length - may.length, rest: entries[0]?.once ? 0 : may.length - first.length, entries })
  }
  const { complaints } = site.house
  return { lists, contact: [complaints?.name, complaints?.phone, complaints?.email].filter(Boolean).join(', ') || null }
}

const says = (message: string, status: number) => Response.json({ errors: [{ message }] }, { status })
/**
 * “Look for a person”. Whoever may not ask hears so before anything is read, and hears the same whoever was typed. What
 * was typed comes in the body of the request and goes nowhere: not into an address, the log or the record of changes,
 * which only says that this person has looked, and when.
 */
export const lookForPerson: PayloadHandler = async (req) => {
  if (!isEditorOrOwner({ req })) throw new Forbidden(req.t)
  const typed = ((await req.json?.().catch(() => null)) as { typed?: unknown } | null)?.typed, sought = understood(typeof typed === 'string' ? typed : '')
  if (typeof sought === 'string') return says(sought, 400)
  try {
    await write(req, { action: 'looked for a person', area: 'enquiries', title: 'Look for a person' })
  } catch {
    return says('This look could not be written into the record of changes, so it was not made. Please try again.', 500)
  }
  // Its own line says more than that the list of requests was read.
  req.context.ownLine = true
  try {
    return Response.json(await lookFor(req, sought), { headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    const { name, code, cause } = e as { name?: string; code?: string; cause?: { code?: string } }
    req.payload.logger.error({ kind: name, code: code ?? cause?.code }, 'A look for a person could not be finished.')
    return says('The look could not be finished, so nothing of it is shown. Please try again in a few minutes.', 503)
  }
}
