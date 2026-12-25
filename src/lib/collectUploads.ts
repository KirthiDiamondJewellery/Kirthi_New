import type { Field } from 'payload'

type Id = number | string
/** The two libraries files are kept in, pictures and film for the site and papers for the house, and the two lists other entries rest on in the same way. */
export type Library = 'media' | 'documents' | 'authors' | 'testimonials'
const idOf = (v: unknown): Id | null =>
  typeof v === 'number' || typeof v === 'string' ? v : v && typeof v === 'object' && 'id' in v ? ((v as { id: Id }).id ?? null) : null

function richText(node: unknown, out: Set<Id>, library: Library) {
  if (Array.isArray(node)) return node.forEach((n) => richText(n, out, library))
  if (!node || typeof node !== 'object') return
  const n = node as Record<string, unknown>
  if (n.type === 'upload' && n.relationTo === library) {
    const id = idOf(n.value)
    if (id !== null) out.add(id)
  }
  for (const v of Object.values(n)) if (v && typeof v === 'object') richText(v, out, library)
}

function walk(fields: Field[], data: Record<string, unknown> | null | undefined, out: Set<Id>, library: Library) {
  if (!data) return
  for (const f of fields) {
    if (f.type === 'tabs') {
      for (const tab of f.tabs) walk(tab.fields, 'name' in tab && tab.name ? (data[tab.name] as Record<string, unknown>) : data, out, library)
    } else if (f.type === 'row' || f.type === 'collapsible') {
      walk(f.fields, data, out, library)
    } else if (f.type === 'group') {
      walk(f.fields, 'name' in f && f.name ? (data[f.name] as Record<string, unknown>) : data, out, library)
    } else if (f.type === 'array') {
      for (const row of (data[f.name] as Record<string, unknown>[] | undefined) ?? []) walk(f.fields, row, out, library)
    } else if (f.type === 'blocks') {
      for (const row of (data[f.name] as Record<string, unknown>[] | undefined) ?? []) {
        const block = f.blocks.find((b) => b.slug === row.blockType)
        if (block) walk(block.fields, row, out, library)
      }
    } else if ((f.type === 'upload' || f.type === 'relationship') && f.relationTo === library) {
      const v = data[f.name]
      for (const item of Array.isArray(v) ? v : [v]) {
        const id = idOf(item)
        if (id !== null) out.add(id)
      }
    } else if (f.type === 'richText') {
      richText(data[f.name], out, library)
    }
  }
}

/** Every media item (or paper, author or testimonial) a document refers to, wherever it sits: fields, arrays, blocks, tabs and rich text. */
export function collectUploads(fields: Field[], data: Record<string, unknown>, library: Library = 'media'): Id[] {
  const out = new Set<Id>()
  walk(fields, data, out, library)
  return [...out]
}
