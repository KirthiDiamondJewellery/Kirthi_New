import { readdirSync, readFileSync } from 'fs'
import type { Field } from 'payload'
import { describe, expect, it, vi } from 'vitest'
import { blocks } from '@/blocks'
import * as content from '@/collections/content'
import * as library from '@/collections/Media'
import * as shop from '@/collections/shop'
import * as globals from '@/globals'
import * as selling from '@/globals/selling'
import { placeOf } from '@/lib/placeOf'

// The library the admin is made of brings stylesheets, which only a browser reads.
vi.mock('@payloadcms/ui', () => ({ SetStepNav: () => null }))
/** Read by staff, or by the admin itself. */
const STAFF = ['enquiries', 'audit-log', 'problems', 'redirects', 'documents', 'verification', 'gold-rate', 'orders', 'order-events', 'complaints']
/** Boxes of “Selling online” that are read by what is still being built: buying and the timer, the pages. When these are there, this list goes. */
const COMING = ['payMinutes', 'paymentNote', 'bisNumber'].map((name) => `selling.${name}`)
const SAYS = /not (yet )?(shown|used)|not on a page|for your own records|for finding it/i

const files = ['src/app/(frontend)', 'src/app', 'src/components', 'src/lib', 'src/hooks', 'src/jobs']
  .flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('(payload)') && !f.startsWith('admin/')).map((f) => readFileSync(`${d}/${f}`, 'utf8')))
  .join('\n')
const read = (name: string) => new RegExp(`(\\.${name}\\b|[{,]\\s*${name}\\s*[,}:=]|'${name}'|\\b${name}:)`).test(files)

/** Boxes nothing on the site reads, and that do not say so. Boxes whose name is a common word can slip through; those with a name of their own cannot. */
function silent(where: string, fields: Field[], said = false): string[] {
  return fields.flatMap((f) => {
    const admin = ('admin' in f ? f.admin : undefined) as { hidden?: boolean; description?: unknown } | undefined
    if (admin?.hidden || ('hidden' in f && f.hidden) || f.type === 'ui') return []
    const says = said || SAYS.test(String(admin?.description ?? ''))
    const name = 'name' in f ? f.name : undefined
    const at = name ? `${where}.${name}` : where
    const own = name && !says && !read(name) ? [at] : []
    const inner = f.type === 'tabs' ? f.tabs.flatMap((t) => silent('name' in t && t.name ? `${at}.${t.name}` : at, t.fields, says || /not used yet/.test(String(t.description ?? ''))))
      : 'fields' in f ? silent(at, f.fields, says)
      : []
    return [...own, ...inner]
  })
}

const every = [...Object.values(content), ...Object.values(library), ...Object.values(shop), ...Object.values(globals), ...Object.values(selling)]
  .filter((c): c is Extract<typeof c, { slug: string; fields: Field[] }> => Boolean(c && typeof c === 'object' && 'slug' in c && 'fields' in c))

describe('a box in the admin that has no effect on the site', () => {
  it('says so', () => {
    const lists = every.filter((c) => !STAFF.includes(c.slug))
    expect(lists.length).toBeGreaterThan(12)
    const found = [...lists.flatMap((c) => silent(c.slug, c.fields, SAYS.test(String((c as { admin?: { description?: unknown } }).admin?.description ?? '')))), ...blocks.flatMap((b) => silent(b.slug, b.fields))]
    expect(found.filter((box) => !COMING.includes(box))).toEqual([])
  })
  it('would be noticed', () => expect(silent('try', [{ type: 'row', fields: [{ name: 'quiteUnheardOf', type: 'text' }] }])).toEqual(['try.quiteUnheardOf']))
})

describe('a column of a list that has no box of its own', () => {
  const columns = (fields: Field[]): string[] => fields.flatMap((f) => (f.type === 'ui' ? [f.admin?.components?.Cell].filter((c) => typeof c === 'string') : f.type === 'tabs' ? f.tabs.flatMap((t) => columns(t.fields)) : 'fields' in f ? columns(f.fields) : []))
  // Payload draws it in the form as well, where nobody sees it and there is no row to read. A fault there stands in the list of faults each time a form is opened.
  it('stays quiet in the form', async () => {
    const found = every.flatMap((c) => columns(c.fields)).map((path) => path.replace('@/components/admin/', '').split('#'))
    expect(found.map(([, name]) => name).sort()).toEqual(['DaysLeft', 'OrderNeedsCell', 'PieceNowCell'])
    for (const [file, name] of found) expect(await (await import(`../../src/components/admin/${file}.tsx`))[name]({}), name).toBeNull()
  })
})

describe('a call to action', () => {
  it('asks only for what the chosen button uses', () => {
    const { fields } = blocks.find((b) => b.slug === 'callToAction')!
    const asked = (action: string) => fields.flatMap((f) => ('name' in f && (!f.admin?.condition || f.admin.condition({}, { action }, {} as never)) ? [f.name] : []))
    const always = ['heading', 'text', 'action']
    expect(asked('consultation')).toEqual([...always, 'label', 'context'])
    expect(asked('link')).toEqual([...always, 'label', 'link'])
    for (const action of ['whatsapp', 'call', 'directions']) expect(asked(action)).toEqual(always)
  })
})

describe('where something stands in a form', () => {
  const pages = content.Pages.fields
  it('is said in the words staff see there', () => {
    const page = { title: 'x', layout: [{ blockType: 'richText' }, { blockType: 'processSteps', steps: [{}, { title: 'x' }] }], seo: { description: 'x' } }
    expect(placeOf(pages, page, 'title')).toBe('Title')
    expect(placeOf(pages, page, 'slug')).toBe('Address')
    expect(placeOf(pages, page, 'seo.description')).toBe('Search and sharing, Description')
    expect(placeOf(pages, page, 'layout.0.body.root.children.0.text')).toMatch(/section 1 \(Text\), Body$/)
    expect(placeOf(pages, page, 'layout.1.steps.1.title')).toMatch(/section 2 \(Process steps\), Steps, row 2, Title$/)
  })
  it('falls back to the path it was given', () => expect(placeOf(pages, {}, 'nowhere.3')).toBe('nowhere.3'))
})
