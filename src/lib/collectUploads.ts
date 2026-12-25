import type { Field } from 'payload'
import { eachBox, idOf, type Id } from './eachBox'

/** The two libraries files are kept in, pictures and film for the site and papers for the house, and the two lists other entries rest on in the same way. */
export type Library = 'media' | 'documents' | 'authors' | 'testimonials'

function richText(node: unknown, out: Set<Id>, library: Library) {
  if (Array.isArray(node)) return node.forEach((n) => richText(n, out, library))
  if (!node || typeof node !== 'object') return
  const n = node as Record<string, unknown>, id = n.type === 'upload' && n.relationTo === library ? idOf(n.value) : null
  if (id !== null) out.add(id)
  for (const v of Object.values(n)) if (v && typeof v === 'object') richText(v, out, library)
}

/** Every media item (or paper, author or testimonial) a document refers to, wherever it sits: fields, arrays, blocks, tabs and rich text. */
export function collectUploads(fields: Field[], data: Record<string, unknown>, library: Library = 'media'): Id[] {
  const out = new Set<Id>()
  eachBox(fields, data, (f, holder) => {
    if (f.type === 'richText') return richText(holder[f.name], out, library)
    if ((f.type !== 'upload' && f.type !== 'relationship') || f.relationTo !== library) return
    for (const v of [holder[f.name]].flat()) { const id = idOf(v); if (id !== null) out.add(id) }
  })
  return [...out]
}
