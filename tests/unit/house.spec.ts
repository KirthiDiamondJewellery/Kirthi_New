import type { Field } from 'payload'
import { en } from 'payload/i18n/en'
import { describe, expect, it } from 'vitest'
import config from '@/payload.config'

type Found = { where: string; field: Field }
/** Every field of the admin, wherever it is: in rows, tabs, groups, lists and blocks. */
const walk = (fields: Field[], where: string): Found[] => fields.flatMap((f): Found[] => {
  // What the sign-in keeps for itself is on no screen.
  const kept = f as { hidden?: boolean; admin?: { disabled?: boolean; hidden?: unknown } }
  if (kept.hidden || kept.admin?.disabled || kept.admin?.hidden === true || f.type === 'ui') return []
  const here = `${where}.${'name' in f && f.name ? f.name : f.type}`
  if (f.type === 'tabs') return f.tabs.flatMap((t) => walk(t.fields, here))
  if (f.type === 'blocks') return f.blocks.flatMap((b) => walk(b.fields, `${here}.${b.slug}`))
  return [{ where: here, field: f }, ...('fields' in f ? walk(f.fields, here) : [])]
})

describe('what holds for every field in the admin', async () => {
  const { collections, globals } = await config
  const own = collections.filter((c) => !c.slug.startsWith('payload-'))
  const all = [...own, ...globals].flatMap((c) => walk(c.fields, c.slug)).filter(({ field }) => !('name' in field && ['createdAt', 'updatedAt'].includes(field.name)))

  it('a list offers no column, no filter and no box to change for what staff do not see, nor a column for what has no value', () => {
    // What Payload itself keeps about an entry or a file is hidden in the form, but useful in the list.
    const PAYLOADS = ['id', 'updatedAt', 'createdAt', 'deletedAt', 'url', 'thumbnailURL', 'mimeType', 'filesize', 'width', 'height', 'focalX', 'focalY', 'filename', 'sizes']
    const offered = (fields: Field[], where: string): string[] => fields.flatMap((f) => {
      const a = (f.admin ?? {}) as Record<string, unknown>, here = `${where}.${'name' in f && f.name ? f.name : f.type}`
      // Some columns are worked out from the whole row, such as what is needed for an order.
      if (f.type === 'ui') return a.disableListColumn || (a.components as { Cell?: unknown } | undefined)?.Cell ? [] : [here]
      if (a.hidden === true) return PAYLOADS.includes((f as { name: string }).name) || (a.disableListColumn && a.disableListFilter && a.disableBulkEdit) ? [] : [here]
      return f.type === 'tabs' ? f.tabs.flatMap((t) => offered(t.fields, here)) : 'fields' in f ? offered(f.fields, here) : []
    })
    expect(own.flatMap((c) => offered(c.fields, c.slug))).toEqual([])
  })
  it('days are typed and shown with the day first', () => {
    const days = all.filter(({ field }) => field.type === 'date')
    expect(days.length).toBeGreaterThan(10)
    const other = days.filter(({ field }) => !/^dd\/MM\/yyyy/.test((field as { admin?: { date?: { displayFormat?: string } } }).admin?.date?.displayFormat ?? ''))
    expect(other.map(({ where }) => where)).toEqual([])
  })
  it('a box that takes several words says that each of them ends with Enter', () => {
    const several = all.filter(({ field }) => field.type === 'text' && field.hasMany)
    expect(several.map(({ where }) => where)).toEqual(expect.arrayContaining([expect.stringMatching(/^selling\..*alertsTo$/), expect.stringMatching(/^boutiques\..*languages$/)]))
    expect(several.filter(({ field }) => !/press Enter$/.test(String((field.admin as { placeholder?: unknown } | undefined)?.placeholder ?? ''))).map(({ where }) => where)).toEqual([])
  })
  it('a folded row says what is in it, where it holds words', () => {
    const rows = all.filter(({ field }) => field.type === 'array')
    const named = rows.filter(({ field }) => (field as { admin?: { components?: { RowLabel?: unknown } } }).admin?.components?.RowLabel).map(({ where }) => where)
    expect(rows.length).toBeGreaterThan(10)
    expect(named).toEqual(expect.arrayContaining(['home.parts', 'banned-vocabulary.terms', 'journal.takeaways', 'boutiques.exceptions'].map((w) => expect.stringContaining(w.split('.')[1]))))
  })
  it('the button that adds a line says what it adds', () => {
    const adds = Object.fromEntries(all.flatMap(({ field }) => (field.type === 'array' ? [[field.name, field.labels?.singular]] : [])))
    expect(adds).toMatchObject({ menu: 'entry', children: 'link', footer: 'link', social: 'link', hours: 'line', exceptions: 'special day', piecesDescribed: 'piece', making: 'stage', leadTimes: 'lead time', gallery: 'image or film' })
  })
  it('every page looks after what was typed and not saved: into the draft where there is one, and elsewhere by leaving “Save” to be pressed again', () => {
    const drafts = (c: (typeof own)[number]) => Boolean(c.versions?.drafts)
    expect(own.filter((c) => !c.admin.components?.edit?.beforeDocumentControls?.includes(`@/components/admin/KeepWork#${drafts(c) ? 'KeepWork' : 'StillUnsaved'}`)).map((c) => c.slug)).toEqual([])
    expect(globals.filter((g) => !g.admin.components?.elements?.beforeDocumentControls?.includes('@/components/admin/KeepWork#StillUnsaved')).map((g) => g.slug)).toEqual([])
  })
  it('fields are called by words: no capitals in the middle, no computer words', () => {
    const labels = all.flatMap(({ where, field }) => ('label' in field && typeof field.label === 'string' ? [[where, field.label] as const] : []))
    expect(labels.length).toBeGreaterThan(200)
    // Names and short forms keep their capitals.
    const kept = /\b(WhatsApp|Google|Bing|Instagram|Kirthi|Kochi|Calicut|Boutique|Journal|Heritage|Maison|India|GST|PAN|GIA|IGI|AI|ID|OG|URL|HUID|FAQ|IndexNow|Search Console|YouTube|Vimeo|Embed|Facebook|Razorpay|National Consumer Helpline)\b/g
    expect(labels.filter(([, l]) => /\s[A-Z]/.test(l.replace(kept, 'x')) || /\b(Url|Faqs|Id)\b/.test(l)).map(([w, l]) => `${w}: ${l}`)).toEqual([])
  })
  it('a row is known by its name where it has one', () => {
    const parts = all.find(({ where }) => /^home\..*parts$/.test(where))?.field as { admin?: { components?: { RowLabel?: { clientProps?: { from?: string[] } } } } }
    expect(parts.admin?.components?.RowLabel?.clientProps?.from?.slice(0, 2)).toEqual(['label', 'part'])
  })
  it('nothing about the staff or the site goes to another company', async () => {
    const { admin, telemetry } = await config
    expect([admin.avatar, telemetry]).toEqual(['default', false])
  })
  it('nobody meets a technical tab, and no picture is fetched from an address on the internet', () => {
    for (const c of [...own, ...globals]) expect(c.admin?.hideAPIURL, c.slug).toBe(true)
    for (const c of own.filter((c) => c.upload)) expect(c.upload.pasteURL, c.slug).toBe(false)
  })
  it('a sentence of the admin that the house puts in other words is one the admin has, and says it plainly', async () => {
    // The editor for texts brings sentences of its own.
    const own = Object.entries((await config).i18n.translations?.en ?? {}).filter(([part]) => part !== 'lexical').flatMap(([part, texts]) => Object.entries(texts as Record<string, string>).map(([key, text]) => ({ part, key, text })))
    const has = en.translations as unknown as Record<string, Record<string, string>>
    expect(own.length).toBeGreaterThan(5)
    expect(own.filter(({ part, key }) => !has[part]?.[key]).map(({ part, key }) => `${part}:${key}`)).toEqual([])
    expect(own.filter(({ text }) => /[—–!]|went wrong/.test(text))).toEqual([])
  })
  it('the list behind “/” in a text calls things what everybody calls them', async () => {
    const { lexical } = (await config).i18n.translations!.en as unknown as { lexical: Record<string, { label: string }> }
    expect(['upload', 'unorderedList', 'orderedList', 'blockquote', 'horizontalRule', 'heading'].map((k) => lexical[k].label)).toEqual(['Picture or film', 'List with dots', 'List with numbers', 'Quotation', 'Line across the page', 'Heading {{headingLevel}}'])
  })
  it('it begins with a picture, and the lists stand at its end', async () => {
    // The editor makes the list in this order, and a group stands where the last of its entries came.
    const { editorConfig } = (await config).editor as unknown as { editorConfig: { resolvedFeatureMap: Map<string, unknown> } }
    expect([...editorConfig.resolvedFeatureMap.keys()].filter((k) => ['upload', 'heading', 'paragraph', 'orderedList', 'unorderedList'].includes(k))).toEqual(['upload', 'heading', 'paragraph', 'orderedList', 'unorderedList'])
  })
})
