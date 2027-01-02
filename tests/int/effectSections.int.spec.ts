import { readFileSync } from 'fs'
import { type Field, getPayload, type Payload } from 'payload'
import type { ReactNode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { blocks } from '@/blocks'
import config from '@/payload.config'
import { paper } from '../paper'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { default: AnyPage } = await import('@/app/(frontend)/[...slug]/page')

/**
 * Every box of every section does something. The test goes through them all by itself: it writes a word that occurs nowhere
 * else, publishes the page, and looks whether a visitor or a program gets it. Of a picture it looks for its file, of an
 * entry for its name, and of a tick, a choice or a number whether the page becomes another one. A new box that does nothing
 * fails here, and so does a new section for which nobody has written down below what it is filled with.
 * The boxes of entries and settings have a test of their own (effect.int.spec.ts).
 */
type Row = Record<string, unknown>
type Box = { path: string; field: Field & { name: string } }

/** Boxes that are for staff, each with its reason. */
const FOR_STAFF: Record<string, string> = {}
/** Boxes that do nothing and go: the group “Layout” of these two keeps only “Hide this section”. An entry for a box that is gone does no harm. */
const GO = ['spacer', 'divider'].flatMap((b) => ['width', 'alignment', 'tone', 'caption', 'credit'].map((f) => `${b}.${f}`))

/** All boxes of a section, by the way that leads to them: “steps.0.title” is the title of the first step. */
function boxes(fields: Field[], at = ''): Box[] {
  return fields.flatMap((f): Box[] => {
    if (f.type === 'array') return boxes(f.fields, `${at}${f.name}.0.`)
    if (f.type === 'row' || f.type === 'collapsible') return boxes(f.fields, at)
    if (f.type === 'group') return boxes(f.fields, 'name' in f && f.name ? `${at}${f.name}.` : at)
    if (f.type === 'ui' || f.type === 'tabs' || f.type === 'blocks' || !('name' in f) || !f.name || f.name === 'id' || f.name === 'blockName') {
      if (['tabs', 'blocks'].includes(f.type)) throw new Error(`The test does not look into ${f.type} yet.`)
      return []
    }
    return [{ path: at + f.name, field: f as Box['field'] }]
  })
}
const put = (row: Row, path: string, value: unknown): Row => {
  const copy = structuredClone(row), steps = path.split('.'), last = steps.pop()!
  let here = copy as Record<string, never>
  for (const s of steps) here = ((here[s] as unknown) ??= (/^\d+$/.test(s) ? {} : []) as never) as never
  ;(here as Row)[last] = value
  return copy
}

let payload: Payload, pageId: number, slug: string, n = 0
const word = () => `zqword${++n}x`
const text = (said: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', textFormat: 0, children: [{ type: 'text', text: said, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] }] } })
const draw = async (node: Promise<ReactNode>) => { let html = ''; for await (const part of (await prerenderToNodeStream(await node)).prelude) html += part; return html.replaceAll('<!-- -->', '').replaceAll('&amp;', '&') }
/** The page with this one section, published and drawn. */
async function seen(section: Row) {
  await payload.update({ collection: 'pages', id: pageId, data: { layout: [section], _status: 'published' } as never, depth: 0 })
  return draw(AnyPage({ params: Promise.resolve({ slug: [slug] }) }))
}

/** What there is to choose from, and the names by which it is found on a page. */
const ids = {} as Record<'photo' | 'photo2' | 'film' | 'still' | 'paper' | 'piece' | 'article' | 'story' | 'commission' | 'quote' | 'faq' | 'person' | 'year' | 'technique' | 'boutique', number>
const found: Partial<Record<keyof typeof ids, string>> = {}
/** What each section is filled with, so that every box of it has something to work on. */
let filled: Record<string, Row> = {}
/** What else a box needs beside it, where that is not so in `filled`. */
let beside: Record<string, Row> = {}
/** What is written into a box where any word would be refused. */
let special: Record<string, { value: unknown; shows: string }> = {}
/** What a picture, a paper or an entry is called on the page. */
let toChoose: Record<string, keyof typeof ids> = {}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['audit-log', 'pages', 'bridal-stories', 'case-studies', 'journal', 'pieces', 'testimonials', 'faqs', 'people', 'timeline', 'techniques', 'boutiques', 'authors', 'media', 'documents'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  const file = (data: Buffer, name: string, mimetype: string) => ({ data, name, mimetype, size: data.length })
  const media = async (as: 'photo' | 'photo2' | 'still' | 'film', data = {}) => {
    const name = as === 'film' ? 'zqfilm.mp4' : `zq${as}.png`, m = await payload.create({ collection: 'media', data: { alt: `Alt of ${as}`, provenance: 'original', source: 'Studio', takenOn: '2026-01-01', ...data } as never, file: as === 'film' ? file(readFileSync(new URL('../film.mp4', import.meta.url)), name, 'video/mp4') : file(png, name, 'image/png') })
    ids[as] = m.id; found[as] = m.filename!.replace(/\.\w+$/, '')
  }
  await media('photo'); await media('photo2'); await media('still'); await media('film', { poster: ids.still })
  ids.paper = (await payload.create({ collection: 'documents', data: { kind: 'Certificate', visitorsMayOpen: true } as never, file: file(paper('effect'), 'zqpaper.pdf', 'application/pdf') })).id; found.paper = `/api/documents/${ids.paper}/certificate`
  const consent = { confirmed: true, document: (await payload.create({ collection: 'documents', data: { kind: 'Consent' } as never, file: file(paper('consent'), 'consent.pdf', 'application/pdf') })).id }
  const entry = async (as: keyof typeof ids, collection: string, data: Row) => { ids[as] = ((await payload.create({ collection: collection as never, data: { _status: 'published', ...data } as never })) as { id: number }).id; found[as] = `zq${as}` }
  const author = (await payload.create({ collection: 'authors', data: { name: 'An author', credentials: 'Goldsmith' } as never })).id
  const two = async (as: keyof typeof ids, collection: string, of: (name: string, second: boolean) => Row) => { await entry(as, collection, of(`zq${as}`, false)); await payload.create({ collection: collection as never, data: { _status: 'published', ...of('Another one', true) } as never }) }
  await two('piece', 'pieces', (name, second) => ({ name, featured: second }))
  await two('article', 'journal', (title, second) => ({ title, summary: 'In short.', directAnswer: 'An answer.', author, publishedOn: second ? '2026-02-01' : '2026-01-01', featured: second }))
  await two('story', 'bridal-stories', (title, second) => ({ title, consent, featured: second }))
  await two('commission', 'case-studies', (title, second) => ({ title, consent, featured: second }))
  await entry('quote', 'testimonials', { kind: 'testimonial', source: 'A client', text: 'zqquote', consentConfirmed: true })
  await entry('faq', 'faqs', { question: 'zqfaq', answer: text('An answer.') })
  await two('person', 'people', (name) => ({ name, role: 'Setter' })); await two('year', 'timeline', (title, second) => ({ year: second ? '1999' : '1975', title })); await two('technique', 'techniques', (name) => ({ name, explanation: 'How it is done.' }))
  const hours = [{ days: ['Monday'], opens: '10:00', closes: '19:00' }]
  await two('boutique', 'boutiques', (name, second) => ({ name, streetAddress: 'A street', locality: second ? 'Calicut' : 'Kochi', phone: second ? '+91 98000 00004' : '+91 98000 00003', whatsapp: '+91 98000 00003', directionsUrl: 'https://maps.example.test/d', hours }))
  await payload.updateGlobal({ slug: 'facts', data: { leadTimes: [{ item: 'A ring', duration: 'Six weeks' }], pricingBasis: 'By weight.' } })
  const made = await payload.create({ collection: 'pages', data: { title: 'Effect', _status: 'published' } as never }); pageId = made.id; slug = made.slug!

  const step = { title: 'A step', text: 'What is done.', media: ids.photo, moreLabel: 'More', moreLink: '/contact' }, chosen = (key: string, id: number) => ({ heading: 'Chosen', mode: 'manual', [key]: [id], limit: 6 })
  filled = {
    hero: { heading: 'A heading', actionLabel: 'Further', actionLink: '/contact', media: ids.photo }, richText: { body: text('A text.') }, image: { media: ids.photo }, imagePair: { first: ids.photo, second: ids.photo2 },
    gallery: { style: 'grid', items: [{ item: ids.photo }, { item: ids.photo2 }] }, film: { film: ids.film }, imageText: { heading: 'Beside', body: text('Words.'), media: ids.photo }, pullQuote: { quote: 'A sentence.' },
    scrollSequence: { heading: 'Steps', steps: [step, step] }, processSteps: { heading: 'Steps', steps: [step, step] }, beforeAfter: { heading: 'Both', before: ids.photo, after: ids.photo2 }, certificate: { heading: 'A report', laboratory: 'GIA', number: '2141438171' },
    specTable: { heading: 'A table', rows: [{ label: 'Gold', value: '18 carat' }] }, comparisonTable: { heading: 'Two', columns: [{ label: 'One' }], rows: [{ label: 'Row', cells: [{ value: 'Cell' }] }] },
    pieceSelection: chosen('pieces', ids.piece), journalSelection: chosen('articles', ids.article), bridalSelection: chosen('stories', ids.story), commissionSelection: chosen('commissions', ids.commission),
    testimonial: { testimonial: ids.quote }, faqGroup: { heading: 'Questions', faqs: [ids.faq] }, people: { heading: 'People', mode: 'manual', people: [ids.person] }, timeline: { heading: 'Dates', mode: 'manual', entries: [ids.year] }, techniques: { heading: 'Craft', mode: 'manual', techniques: [ids.technique] },
    boutiqueCard: { boutiques: [ids.boutique] }, map: { boutique: ids.boutique }, callToAction: { heading: 'Ask', action: 'consultation', label: 'Ask us' }, enquiryForm: { heading: 'Write' }, facts: { heading: 'Facts', show: ['leadTimes', 'pricing'] },
    embed: { url: 'https://vimeo.com/123456789', title: 'A film', picture: ids.photo }, spacer: { size: 'm' }, divider: {},
  }
  beside = {
    ...Object.fromEntries(['pieceSelection', 'journalSelection', 'bridalSelection', 'commissionSelection'].map((b) => [`${b}.limit`, { mode: 'latest' }])),
    'callToAction.link': { action: 'link' }, 'callToAction.label': { action: 'link', link: '/contact' },
  }
  special = { 'hero.actionLink': { value: '/shop', shows: 'href="/shop"' }, 'callToAction.link': { value: '/shop', shows: 'href="/shop"' }, 'embed.url': { value: 'https://vimeo.com/987654321', shows: 'href="https://vimeo.com/987654321"' }, ...Object.fromEntries(['scrollSequence', 'processSteps'].map((b) => [`${b}.steps.0.moreLink`, { value: '/shop', shows: 'href="/shop"' }])) }
  toChoose = { 'film.film': 'film', testimonials: 'quote', media: 'photo2', documents: 'paper', pieces: 'piece', journal: 'article', 'bridal-stories': 'story', 'case-studies': 'commission', faqs: 'faq', people: 'person', timeline: 'year', techniques: 'technique', boutiques: 'boutique' }
}, 240_000)
afterAll(async () => { await payload.db.destroy?.() })

describe.each(blocks.map((b) => [b.slug, b] as const))('the section “%s”', (type, block) => {
  const all = boxes(block.fields).filter((b) => !GO.includes(`${type}.${b.path}`) && !(`${type}.${b.path}` in FOR_STAFF))
  it('is filled here with something that is seen, and is drawn the same twice', async () => {
    expect(filled[type], `Write into “filled” what the section “${type}” is filled with.`).toBeDefined()
    const once = await seen({ blockType: type, ...filled[type] })
    expect(once).toMatch(type === 'spacer' ? /class="space-m"/ : type === 'divider' ? /<hr/ : new RegExp(`data-block="${type}"`))
    expect(await seen({ blockType: type, ...filled[type] })).toBe(once)
  })
  it.each(all.map((b) => [b.path, b.field] as const))('does something with “%s”', async (path, field) => {
    const at = `${type}.${path}`, base = { blockType: type, ...filled[type], ...beside[at] }, now = async (value: unknown) => seen(put(base, path, value))
    if (special[at]) return expect(await now(special[at].value)).toContain(special[at].shows)
    switch (field.type) {
      case 'text': case 'textarea': { const w = word(); return expect(await now(w)).toContain(w) }
      case 'richText': { const w = word(); return expect(await now(text(w))).toContain(w) }
      case 'upload': case 'relationship': {
        const to = String(field.relationTo), as = toChoose[at] ?? toChoose[to], without = await now(field.type === 'relationship' && field.hasMany ? [] : null).catch(() => ''), html = await now(field.type === 'relationship' && field.hasMany ? [ids[as]] : ids[as])
        expect(html, `nothing of ${as}`).toContain(found[as])
        return expect(html, 'the same without it').not.toBe(without)
      }
      case 'checkbox': return expect(await now(true)).not.toBe(await now(false))
      case 'number': return expect(await now(1)).not.toBe(await now(2))
      // Each of the choices makes another page than every other one.
      case 'select': { const of = field.options.map((o) => (typeof o === 'string' ? o : o.value)), pages: string[] = []; for (const o of of) pages.push(await now(field.hasMany ? [o] : o)); return expect(new Set(pages).size, of.join(', ')).toBe(of.length) }
      default: throw new Error(`The test does not know yet how to look at a box of the kind “${field.type}” (${at}).`)
    }
  })
})
