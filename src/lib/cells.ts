import type { FlattenedField, SanitizedConfig, Validate } from 'payload'
import { dayInWords } from './india'
import { PURITIES, purityInWords } from './pricing'
import type { Cell } from './sheet'
import { oneLine } from './text'

/**
 * What people in India write into the cells of a spreadsheet, and what it means. Where something can be read in two ways,
 * neither is chosen: the sentence that is thrown says what is not clear, and what to write instead.
 */
export class Wrong extends Error {}
export const wrong = (says: string): never => { throw new Wrong(says) }
/** Only letters and figures: capitals, blanks and hyphens make no other word of one. */
export const bare = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')
const orList = (words: string[]) => `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`

/** What a cell shows on the screen, in one line. */
export const inWords = (cell: Cell) => oneLine(typeof cell !== 'object' ? String(cell ?? '') : 'day' in cell ? dayInWords(cell.day) : cell.fault)
/** What somebody writes where there is nothing to say. */
const NOTHING = /^([-–—.]+|n\.?\/?a\.?)$/i
/** What stands in a cell, or nothing. `instead`: what to do when a tick or a date stands in it. */
function said(cell: Cell, instead: string): string | null {
  if (typeof cell === 'boolean') return wrong(`there is a tick in this cell. ${instead}`)
  if (typeof cell === 'object') return wrong('day' in cell ? `the spreadsheet has made a date of this, ${dayInWords(cell.day)}. ${instead}` : cell.fault ? `the formula in this cell gives ${cell.fault}. Write the value itself.` : 'there is a formula in this cell whose result was not saved. Open the file in Excel, save it again, or write the value itself.')
  // A sum keeps traces of how a computer counts, such as 4.2000000000000455, which nobody has written and no cell shows.
  const s = typeof cell === 'number' ? String(Number.isInteger(cell) ? cell : Number(cell.toPrecision(12))) : (cell ?? '').normalize('NFC').replace(/[\u200b\u2060\ufeff]/g, '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n').trim()
  return !s || NOTHING.test(s) ? null : s
}
const words = (cell: Cell) => said(cell, typeof cell === 'boolean' ? 'Write it in words.' : 'Format the cell as text, and write it again.')
export const line = (cell: Cell) => { const s = words(cell); return s && oneLine(s) }
export const lines = (cell: Cell) => words(cell)?.replace(/\n{3,}/g, '\n\n') ?? null
/** One paragraph for each line, in the form of the editor. The words are not read as anything but words. */
export function paragraphs(cell: Cell) {
  const s = words(cell), node = { format: '', indent: 0, version: 1, direction: null }
  return s && { root: { type: 'root', ...node, children: s.split(/\n+/).map((text) => ({ type: 'paragraph', ...node, textFormat: 0, children: [{ type: 'text', version: 1, text, format: 0, style: '', mode: 'normal', detail: 0 }] })) } }
}
/** A number from a paper, or from the house itself. As a number in a spreadsheet it loses its noughts, and everything behind its fifteenth figure. */
export function exactly(cell: Cell): string | null {
  if (typeof cell === 'number' ? !Number.isInteger(cell) || Math.abs(cell) >= 1e15 : typeof cell === 'string' && /^\d([.,]\d+)?E\+\d+$/i.test(cell.trim()))
    wrong('the spreadsheet has shortened this number. Format the cell as text, and type the whole number again.')
  return line(cell)
}

/** A column of figures: the unit that may stand behind one, what other units come to, and what to write instead of anything that is not clear. */
type Figures = { unit: RegExp; other?: [RegExp, number][]; write: string; weight?: true; money?: true }
const figure = ({ unit, other = [], write, weight, money }: Figures) => (cell: Cell): number | null => {
  const s = said(cell, write)
  if (s === null) return null
  const unclear = (instead = write) => wrong(`“${s}” is not clear. ${instead}`)
  const [, written = '', behind = ''] = /^([-+]?[\d.,][\d.,\s]*)(.*)$/s.exec(money ? s.replace(/^(₹|rs\.?|inr|rupees)\s*/i, '') : s) ?? []
  let n = written.trim()
  // 1,20,000 as it is written in India, and 120,000 as elsewhere, are the same amount.
  if (money && /^[-+]?\d{1,3}(([,\s]\d{2})*|([,\s]\d{3})*)[,\s]\d{3}(\.\d+)?$/.test(n)) n = n.replace(/[,\s]/g, '')
  const [, before, after] = (!money && /^(\d+),(\d+)$/.exec(n)) || []
  if (after) unclear(`Write ${before}.${after}${after.length === 3 ? ` or ${before}${after}` : ''}.`)
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(n)) unclear()
  const word = behind.trim().replace(/\.$/, ''), times = other.find(([is]) => is.test(word))?.[1]
  if (times) unclear(`Write ${Number((Number(n) * times).toPrecision(12))} if that is meant.`)
  if (word && !unit.test(word)) unclear()
  return Number(n) < 0 || (weight && !Number(n)) ? wrong(`“${s}” cannot be right. Leave the cell empty if it is not known.`) : Number(n)
}
export const FIGURES = {
  grams: figure({ unit: /^(g|gr|gms?|gram(me)?s?)$/i, write: 'Write the weight in grams, for example 4.2.', weight: true }),
  carats: figure({ unit: /^(cts?|carats?)$/i, other: [[/^cents?$/i, 0.01]], write: 'Write the weight in carats, for example 0.45.', weight: true }),
  millimetres: figure({ unit: /^mm$/i, write: 'Write the diameter in millimetres, for example 16.5.' }),
  many: figure({ unit: /^(nos?|pcs?|pieces?|stones?)$/i, write: 'Write the number of stones, for example 12.' }),
  days: figure({ unit: /^days?$/i, other: [[/^weeks?$/i, 7]], write: 'Write the number of days, for example 21.' }),
  rupees: figure({ unit: /^(\/[-=]|rs|inr|rupees?|₹|only|[\s.])+$/i, other: [[/^(l|lakhs?|lacs?)$/i, 100_000], [/^(cr|crores?)$/i, 10_000_000], [/^(k|thousand)$/i, 1000]], write: 'Write the whole amount in rupees, for example 120000.', money: true }),
}

export type Option = { label: string; value: string }
export const optionsOf = (field?: FlattenedField): Option[] => ((field as { options?: (string | Option)[] } | undefined)?.options ?? []).map((o) => (typeof o === 'string' ? { label: o, value: o } : o))
/** Words that say the same as one of the admin. */
const ALSO: Record<string, string> = { ready: 'available', labgrown: 'laboratory-grown' }
/** One of the choices of the admin, by its words, however they are written. */
export function choice(cell: Cell, options: Option[], also = (s: string) => ALSO[bare(s)]): string | null {
  const s = words(cell)
  if (s === null) return null
  const other = also(s)
  return options.find((o) => [o.label, o.value].some((w) => bare(w) === bare(s)) || o.value === other)?.value ?? wrong(`“${s}” is not in the list. Choose ${orList(options.map((o) => o.label))}.`)
}
/** Its carats and its thousandths, such as 18 and 750. */
const numbersOf = (purity: (typeof PURITIES)[number]) => purityInWords(purity)!.match(/\d+/g)!
/** The purity of gold, by either of its numbers: “22K”, “916”, “18 carat (750)”. */
export const purity = (cell: Cell, options: Option[]) => choice(cell, options, (s) => { const all = s.match(/\d+/g) ?? []; return PURITIES.find((p) => all.length && all.every((n) => numbersOf(p).includes(n)))! })
/** The purities that the name of a metal speaks of: “22kt gold”, “18 and 22 carat gold”, “750 gold”. */
export const puritiesIn = (metal: string) => PURITIES.filter((p) => { const [carat, fine] = numbersOf(p); return new RegExp(`\\b(${carat}(\\s*([/,&+-]|and|or)\\s*\\d\\d)*[\\s-]?(k|kt|ct|carats?|karats?)|${fine})\\b`, 'i').test(metal) })

export function yes(cell: Cell): boolean | null {
  if (typeof cell === 'boolean') return cell
  const s = words(cell), is = s && ['yes', 'y', 'true'].includes(bare(s))
  return s === null ? null : is || (!['no', 'n', 'false'].includes(bare(s)) && wrong(`“${s}” is not clear. Write Yes or No.`))
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], AS_DAY = 'Write the day, the month and the year, for example 24/12/2026.'
/** 2026-12-24, or nothing when there is no such day. */
export const isoDay = (y: number, m: number, d: number) => { const iso = [String(y).padStart(4, '0'), String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-'); return !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().startsWith(iso) ? iso : null }
/** A day that is over, as 2026-12-24. The day always stands before the month, as people in India write it. */
export function dayOf(cell: Cell, today: string): string | null {
  const s = typeof cell === 'object' && 'day' in cell ? dayInWords(cell.day) : said(cell, AS_DAY)
  if (s === null) return null
  const unclear = (says = 'is not clear', instead = AS_DAY) => wrong(`“${s}” ${says}. ${instead}`)
  const [, d1, m1, y1] = /^(\d\d?)[\s/.-]+(\d\d?)[\s/.-]+(\d{4}|\d\d)$/.exec(s) ?? [], [, y2, m2, d2] = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(s) ?? []
  const [, d3, m3, y3] = /^(\d\d?)(?:st|nd|rd|th)?[\s/.,-]*([a-z]{3,9})[\s/.,-]*(\d{4}|\d\d)$/i.exec(s) ?? [], [, m4, d4, y4] = /^([a-z]{3,9})[\s.]*(\d\d?)(?:st|nd|rd|th)?[\s,]+(\d{4})$/i.exec(s) ?? []
  const named = (m3 ?? m4)?.toLowerCase(), written = y1 ?? y2 ?? y3 ?? y4, day = Number(d1 ?? d2 ?? d3 ?? d4), month = named ? MONTHS.indexOf(named.slice(0, 3)) + 1 : Number(m1 ?? m2)
  if (!written || (named && !month)) return unclear()
  if (month > 12) return unclear('has no such month', day <= 12 ? `The day comes first: ${month}/${day}/${written}.` : AS_DAY)
  // “98” could be 1998 or 2098, and neither is chosen.
  const year = Number(written.padStart(4, '20')), iso = isoDay(year, month, day)
  if (written.length < 4 && year > Number(today.slice(0, 4))) return unclear(undefined, 'Write the year in full, for example 24/12/2026.')
  if (!iso) return unclear('is not in the calendar')
  return iso > today ? unclear('is still to come', 'Write the day on which it was taken.') : iso
}

/** What the admin itself says of a value: its limits and its rules, so that they stand in one place. */
export function askAdmin(value: unknown, field: FlattenedField | { validate: unknown }, written: Cell, config: SanitizedConfig) {
  const { min, max, validate } = field as { min?: number; max?: number; validate?: Validate }, no = (says: string) => wrong(`“${oneLine(String(written))}” cannot be entered. ${says}`)
  if (typeof value === 'number' && ((min !== undefined && value < min) || (max !== undefined && value > max))) no(max === undefined ? `Write a number, at least ${min}.` : `Write a number from ${min} to ${max}.`)
  // The rules that Payload brings along want these things too, and have nothing to say here: the kind of the value and its limits are known.
  const says = validate?.(value, { ...field, data: {}, siblingData: {}, req: { payload: { config }, t: String } } as never)
  if (typeof says === 'string') no(says)
}
