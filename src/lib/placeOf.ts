import type { Block, Field } from 'payload'
import { toWords } from 'payload/shared'

type Found = { name?: string; label?: unknown; type: string; fields?: Field[]; blocks?: Block[] }
const nameOf = (f: Found) => (typeof f.label === 'string' && f.label ? f.label : toWords(f.name ?? ''))

/** The field of this name, looking through whatever only arranges fields on the screen. */
function find(fields: Field[], name: string): Found | null {
  for (const f of fields) {
    if (f.type === 'tabs') {
      for (const tab of f.tabs) {
        const own = 'name' in tab && tab.name
        const hit = own ? (own === name ? { name, label: tab.label, type: 'group', fields: tab.fields } : null) : find(tab.fields, name)
        if (hit) return hit
      }
    } else if ('name' in f && f.name) {
      if (f.name === name) return f as Found
    } else if ('fields' in f) {
      const hit = find(f.fields, name)
      if (hit) return hit
    }
  }
  return null
}

/** The way to something in a form, and whether it ends in a box that staff can see. */
function wayTo(fields: Field[], data: unknown, path: string): { words: string[]; box: boolean } {
  const words: string[] = [], steps = path.split('.')
  let here = fields, value = data as Record<string, unknown> | undefined
  while (steps.length) {
    const name = steps.shift()!, f = find(here, name)
    if (!f) return { words, box: false }
    words.push(nameOf(f))
    value = value?.[name] as typeof value
    if (f.type === 'array' || f.type === 'blocks') {
      const n = Number(steps.shift())
      if (!Number.isInteger(n)) break
      value = value?.[n] as typeof value
      const block = f.blocks?.find((b) => b.slug === value?.blockType)
      const kind = block?.labels?.singular
      words.push(f.type === 'array' ? `row ${n + 1}` : `section ${n + 1}${typeof kind === 'string' ? ` (${kind})` : ''}`)
      here = block?.fields ?? f.fields ?? []
    } else if (f.type === 'group') here = f.fields ?? []
    else break
  }
  return { words, box: true }
}

/** Where something stands in a form, in the words staff see there: "Content, section 3 (Text)" for the data path "layout.2.body". */
export const placeOf = (fields: Field[], data: unknown, path: string) => wayTo(fields, data, path).words.join(', ') || path
/** A section keeps what was written in it when its box is taken out of the form. No visitor is shown that, and nobody could mend it. */
export const isLeftOver = (fields: Field[], data: unknown, path: string) => /^layout\.\d+\./.test(path) && !wayTo(fields, data, path).box
