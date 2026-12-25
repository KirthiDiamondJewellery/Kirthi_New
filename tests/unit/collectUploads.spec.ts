import type { Field } from 'payload'
import { describe, expect, it } from 'vitest'
import { collectUploads } from '@/lib/collectUploads'

const fields: Field[] = [
  { name: 'hero', type: 'upload', relationTo: 'media' },
  { name: 'file', type: 'upload', relationTo: 'documents' as 'media' },
  { type: 'tabs', tabs: [{ label: 'A', fields: [{ name: 'gallery', type: 'array', fields: [{ name: 'image', type: 'upload', relationTo: 'media' }] }] }, { name: 'seo', fields: [{ name: 'image', type: 'upload', relationTo: 'media' }] }] },
  { name: 'many', type: 'upload', relationTo: 'media', hasMany: true },
  { name: 'layout', type: 'blocks', blocks: [{ slug: 'image', fields: [{ type: 'row', fields: [{ name: 'media', type: 'upload', relationTo: 'media' }] }] }] },
  { name: 'body', type: 'richText' },
]

describe('collectUploads', () => {
  it('finds media in every kind of field, as ids or populated documents, without duplicates, and papers when asked for papers', () => {
    const data = {
      hero: 1, file: 99,
      gallery: [{ image: { id: 2 } }, { image: 1 }, { image: null }],
      seo: { image: 3 },
      many: [4, { id: 5 }],
      layout: [{ blockType: 'image', media: 6 }, { blockType: 'unknown', media: 77 }],
      body: { root: { children: [{ type: 'upload', relationTo: 'media', value: 7 }, { type: 'upload', relationTo: 'documents', value: 98 }, { children: [{ type: 'upload', relationTo: 'media', value: { id: 8 } }] }] } },
    }
    expect(collectUploads(fields, data)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(collectUploads(fields, data, 'documents')).toEqual([99, 98])
  })
  it('returns nothing for an empty document', () => expect(collectUploads(fields, {})).toEqual([]))
})
