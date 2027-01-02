import type { Block, Field, TextareaFieldValidation, TextFieldSingleValidation, UploadField } from 'payload'
import { text, textarea, toWords } from 'payload/shared'

import { FILMS } from '.'
import { orSay } from './kinds'

/** The words a row can be known by: its name if it has one, else the first of its short texts and choices that is filled in. */
const NAMES = ['label', 'title', 'name', 'heading', 'question']
const inRow = (fields: Field[]): Field[] => fields.flatMap((f) => (f.type === 'row' ? inRow(f.fields) : [f]))
const wordsOf = (fields: Field[]): string[] => inRow(fields)
  .flatMap((f) => ('name' in f && ['text', 'textarea', 'select', 'date'].includes(f.type) ? [f.name] : []))
  .sort((a, b) => Number(NAMES.includes(b)) - Number(NAMES.includes(a)))

/** What a field is called on the screen when nobody has said it: "Use instead", not "Use Instead", and no computer words. */
const SAID: Record<string, string> = { faqs: 'Questions and answers', url: 'Web address', reportUrl: 'Address of the report', whatsapp: 'WhatsApp', analyticsId: 'Analytics ID' }
const called = (name: string) => SAID[name] ?? toWords(name).replace(/(?<=\s)[A-Z]/g, (c) => c.toLowerCase())
/** What one line of a list is called, on the button that adds it and while it is empty. Without this it is “Add Child” and “Add Hour”. */
const ONE: Record<string, string> = { menu: 'Entry', children: 'Link', footer: 'Link', social: 'Link', hours: 'Line', exceptions: 'Special day', piecesDescribed: 'Piece', making: 'Stage' }

/** Payload asks of a box that is required only that something is in it. A space is something, and would give a page without a name. */
const filled = <T>(v: T) => (typeof v === 'string' && !v.trim() ? '' : v) as T
const NOT_BLANK = { text: ((v, o) => text(filled(v), o)) as TextFieldSingleValidation, textarea: ((v, o) => textarea(filled(v), o)) as TextareaFieldValidation }

/** A block used in several places stays one and the same. */
const seen = new WeakMap<Block, Block>()
const houseBlock = (b: Block): Block => { if (!seen.has(b)) seen.set(b, { ...b, fields: houseFields(b.fields) }); return seen.get(b)! }

/**
 * What holds for every field in the admin, whoever adds it. Days are typed and shown the Indian way: with the month first,
 * 5 March would be kept as 3 May, and nobody would notice. A folded row says what is in it instead of "Part 03". Names are written as words.
 * And a box that is required is not filled by a space.
 */
export function houseFields(fields: Field[]): Field[] {
  return fields.map((field): Field => {
    const f = 'name' in field && field.name && field.type !== 'ui' && field.type !== 'join' && field.label === undefined ? ({ ...field, label: called(field.name) } as Field) : field
    if ((f.type === 'text' || f.type === 'textarea') && f.required && !f.validate) return { ...f, validate: NOT_BLANK[f.type] } as Field
    // Of several words each counts only after Enter, and what was typed without it is gone with the next tap. The admin's own “Select a value” does not say so.
    if (f.type === 'text' && f.hasMany) return { ...f, admin: { placeholder: 'Type one, then press Enter', ...f.admin } } as Field
    if (f.type === 'tabs') return { ...f, tabs: f.tabs.map((t) => ({ ...t, fields: houseFields(t.fields) })) }
    if (f.type === 'blocks') return { ...f, blocks: f.blocks.map(houseBlock) }
    // A box that takes one kind of file only says so when the other stands in it.
    const only = f.type === 'upload' && !f.validate && f.filterOptions, films = only === FILMS
    if (films || (only && (only as { mimeType?: unknown }).mimeType)) return { ...f, validate: orSay(films ? 'This is a photograph. Please choose a film here.' : 'This is a film. Please choose a photograph here.') } as Field
    if (f.type === 'date') {
      const hour = f.admin?.date?.pickerAppearance === 'dayAndTime'
      return { ...f, admin: { placeholder: hour ? undefined : 'dd/mm/yyyy', ...f.admin, date: hour ? { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm', timeFormat: 'HH:mm' } : { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' } } }
    }
    if (f.type === 'array') {
      const from = wordsOf(f.fields), picture = inRow(f.fields).find((x) => x.type === 'upload' && x.relationTo === 'media') as UploadField | undefined, label = typeof f.labels?.singular === 'string' ? f.labels.singular : (ONE[f.name] ?? called(f.name).replace(/s$/, ''))
      const RowLabel = f.admin?.components?.RowLabel ?? { path: '@/components/admin/RowName#RowName', clientProps: { label, from, ...(picture ? { picture: picture.name } : {}) } }
      // “Add special day”: in the middle of the button's words it begins small.
      return { ...f, labels: { singular: label.charAt(0).toLowerCase() + label.slice(1), plural: f.labels?.plural ?? called(f.name) }, fields: houseFields(f.fields), admin: { ...f.admin, components: { ...f.admin?.components, RowLabel } } }
    }
    return 'fields' in f ? ({ ...f, fields: houseFields(f.fields) } as Field) : f
  })
}
