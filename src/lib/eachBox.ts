import type { Field, FieldAffectingData } from 'payload'

export type Row = Record<string, unknown>
export type Id = number | string
export type Box = FieldAffectingData & { name: string }
/**
 * `holder` is what the box stands in, so its content is `holder[box.name]`, and `section` the section it stands in, if it
 * stands in one. `path` is the way to it, as “layout.2.body”, and `notes` what is said beside it and beside what it stands in.
 */
type Visit = (box: Box, holder: Row, section: Row | undefined, path: string, notes: string) => void

export const idOf = (v: unknown): Id | null =>
  typeof v === 'number' || typeof v === 'string' ? v : v && typeof v === 'object' && 'id' in v ? ((v as { id: Id }).id ?? null) : null
const noteOf = (f: Field) => { const note = (f as { admin?: { description?: unknown } }).admin?.description; return typeof note === 'string' ? `${note} ` : '' }

/** Looks at every box of an entry, wherever it sits: under tabs, in rows, groups, lists and sections. */
export function eachBox(fields: Field[], data: Row | null | undefined, visit: Visit, section?: Row, at = '', beside = '') {
  if (!data) return
  for (const f of fields) {
    const notes = beside + noteOf(f)
    const within = (inner: Field[], name: string | false | undefined) => (name ? eachBox(inner, data[name] as Row, visit, section, `${at}${name}.`, notes) : eachBox(inner, data, visit, section, at, notes))
    const rows = (name: string, each: (r: Row, at: string) => void) => { if (Array.isArray(data[name])) (data[name] as Row[]).forEach((r, i) => each(r, `${at}${name}.${i}.`)) }
    if (f.type === 'tabs') for (const t of f.tabs) within(t.fields, 'name' in t && t.name)
    else if (f.type === 'row' || f.type === 'collapsible') within(f.fields, undefined)
    else if (f.type === 'group') within(f.fields, 'name' in f && f.name)
    else if (f.type === 'array') rows(f.name, (r, to) => eachBox(f.fields, r, visit, section, to, notes))
    else if (f.type === 'blocks') rows(f.name, (r, to) => eachBox(f.blocks.find((b) => b.slug === r?.blockType)?.fields ?? [], r, visit, r, to, notes))
    else if ('name' in f && f.name) visit(f as Box, data, section, at + f.name, notes)
  }
}
