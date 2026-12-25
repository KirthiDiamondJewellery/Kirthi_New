import type { Field, FieldAffectingData } from 'payload'

export type Row = Record<string, unknown>
export type Id = number | string
export type Box = FieldAffectingData & { name: string }
type Visit = (box: Box, holder: Row, inSection: boolean) => void

export const idOf = (v: unknown): Id | null =>
  typeof v === 'number' || typeof v === 'string' ? v : v && typeof v === 'object' && 'id' in v ? ((v as { id: Id }).id ?? null) : null

/** Looks at every box of an entry, wherever it sits: under tabs, in rows, groups, lists and sections. `holder` is what the box stands in, so its content is `holder[box.name]`. */
export function eachBox(fields: Field[], data: Row | null | undefined, visit: Visit, inSection = false) {
  if (!data) return
  const rows = (name: string) => (Array.isArray(data[name]) ? (data[name] as Row[]) : [])
  for (const f of fields) {
    if (f.type === 'tabs') for (const t of f.tabs) eachBox(t.fields, 'name' in t && t.name ? (data[t.name] as Row) : data, visit, inSection)
    else if (f.type === 'row' || f.type === 'collapsible') eachBox(f.fields, data, visit, inSection)
    else if (f.type === 'group') eachBox(f.fields, 'name' in f && f.name ? (data[f.name] as Row) : data, visit, inSection)
    else if (f.type === 'array') for (const r of rows(f.name)) eachBox(f.fields, r, visit, inSection)
    else if (f.type === 'blocks') for (const r of rows(f.name)) eachBox(f.blocks.find((b) => b.slug === r?.blockType)?.fields ?? [], r, visit, true)
    else if ('name' in f && f.name) visit(f as Box, data, inSection)
  }
}
