import type { Field } from 'payload'

type Row = Record<string, unknown>
type Box = { at: string; field: Field & { name: string } }
type Given = { value?: unknown; with?: Row }
/**
 * One list, setting or section, filled in box by box. `base` is an entry with what has to be there, and with one row in each list.
 * `given` says for a box what to write into it where that cannot be guessed, or what else has to be filled in for it to count.
 * `staff` names the boxes that are for the staff, each with the reason. `save` publishes the entry, and `read` gives everything
 * that somebody outside can read of it.
 */
export type Fill = { fields: Field[]; base: Row; given?: Record<string, Given>; staff?: Record<string, string>; save: (data: Row) => Promise<unknown>; read: () => Promise<string>; picture?: number }

/** Every box somebody can fill in. A list is looked into once, and sections are tried by themselves. */
export function boxesOf(fields: Field[], at = ''): Box[] {
  return fields.flatMap((f): Box[] => {
    if (f.type === 'ui' || ('name' in f && f.name === '_status') || ('hidden' in f && f.hidden) || (f.admin as { hidden?: boolean; readOnly?: boolean } | undefined)?.hidden || (f.admin as { readOnly?: boolean } | undefined)?.readOnly) return []
    if (f.type === 'tabs') return f.tabs.flatMap((t) => boxesOf(t.fields, 'name' in t && t.name ? `${at}${t.name}.` : at))
    if (f.type === 'row' || f.type === 'collapsible') return boxesOf(f.fields, at)
    if (f.type === 'group') return boxesOf(f.fields, 'name' in f && f.name ? `${at}${f.name}.` : at)
    if (f.type === 'array') return boxesOf(f.fields, `${at}${f.name}.0.`)
    return [{ at: at + f.name, field: f as Box['field'] }]
  })
}
/** The same entry with one box filled in. Where the row it stands in does not exist, one is made. */
function put(data: Row, at: string, value: unknown): Row {
  const copy = structuredClone(data), way = at.split('.'), last = way.pop()!
  const holder = way.reduce<Row>((h, k, i) => (h[k] ??= /^\d+$/.test(way[i + 1] ?? '') ? [] : {}) as Row, copy)
  holder[last] = value
  return copy
}
const has = (data: Row, at: string) => at.split('.').reduce<unknown>((h, k) => (h as Row | undefined)?.[k], data)
export const rich = (text: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text, format: 0, style: '', mode: 'normal', detail: 0, version: 1 }] }] } })
/** What is written into a box that says nothing of its own. */
function values({ field }: Box, word: string, base: unknown, picture?: number): unknown[] {
  switch (field.type) {
    case 'text': return [field.hasMany ? [word] : word]
    case 'textarea': return [word]
    case 'richText': return [rich(word)]
    case 'email': return [`${word.toLowerCase()}@test.invalid`]
    case 'number': return [7]
    case 'checkbox': return [!base]
    case 'date': return ['2026-05-04T00:00:00.000Z']
    case 'select': return field.options.map((o) => (typeof o === 'string' ? o : o.value)).filter((o) => o !== (base ?? field.defaultValue))
    case 'upload': return picture ? [picture] : []
    default: return []
  }
}

/** The boxes that change nothing anybody outside can read. A word has to turn up itself, and for everything else something has to be different. */
export async function silent({ fields, base, given = {}, staff = {}, save, read, picture }: Fill): Promise<string[]> {
  const all = boxesOf(fields), out: string[] = Object.keys(staff).filter((at) => !all.some((b) => b.at === at)).map((at) => `${at} stands on the list and is no box any more`)
  // Saved twice with nothing changed, everything reads the same. Otherwise a difference would prove nothing.
  const twice: string[] = []
  for (let i = 0; i < 2; i++) { await save(base); await new Promise((go) => setTimeout(go, 1100)); twice.push(await read()) }
  const off = [...twice[0]].findIndex((c, i) => c !== twice[1][i])
  if (twice[0] !== twice[1]) return [`What is read changes by itself: ${twice[0].slice(Math.max(0, off - 80), off + 60)}`]
  let n = 0
  for (const box of all) {
    if (box.at in staff) continue
    const g = given[box.at] ?? {}, from = { ...structuredClone(base), ...structuredClone(g.with ?? {}) }, word = `Zqeffect${String.fromCharCode(97 + Math.floor(n / 26), 97 + (n++ % 26))}`
    const tried = 'value' in g ? [g.value] : values(box, word, has(from, box.at), picture)
    if (!tried.length) { out.push(`${box.at}: nobody has said what to write into it`); continue }
    await save(from)
    const before = await read()
    let speaks = false
    for (const value of tried) {
      await save(put(from, box.at, value))
      const after = await read()
      speaks ||= 'value' in g || !/^(text|textarea|richText|email)$/.test(box.field.type) ? after !== before : after.toLowerCase().includes(word.toLowerCase())
      if (speaks) break
    }
    if (!speaks) out.push(box.at)
  }
  await save(base)
  return out
}
