import type { FlattenedField, SanitizedConfig, Validate } from 'payload'
import { dayInWords } from './india'
import { numbersOf, UNSAID } from './pieceWords'
import { PURITIES } from './pricing'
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
/** The number of a piece in the same way, but what stands between two figures counts: KD-100-1 is not KD-1001, and may be the first photograph of KD-100. */
export const numbered = (s: string) => s.normalize('NFKC').split(/(?<=\d)[^\p{L}\p{M}\p{N}]+(?=\d)/u).map(bare).join('-')
/** Words without what nobody sees in them: which blank it is, and signs that a telephone puts around a number. The two that join the letters of Malayalam stay. */
export const plainly = (s: string) => oneLine(s.normalize('NFC').replace(/[\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, ''))
const orList = (words: string[]) => `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`

/** What a cell shows on the screen, in one line. */
export const inWords = (cell: Cell) => oneLine(typeof cell !== 'object' ? String(cell ?? '') : 'day' in cell ? dayInWords(cell.day) : 'time' in cell ? cell.time : 'percent' in cell ? `${cell.percent}%` : cell.fault)
/** What somebody writes where there is nothing to say, and where the same is meant as in the row above. An error that was copied from another list comes as words. */
const NOTHING = /^([-–—.]+|n\.?\/?a\.?)$/i, ABOVE = /^[-–—\s]*(["“”„″〃]|''|’’|,,|do|ditto|same|(same )?as above)[-–—.\s]*$/i, ERROR = /^(#[A-Z]+(\/0)?[!?]|#N\/A|#{3,}|Err:\d+)$/
/** What stands in a cell, or nothing. `instead`: what to do when a tick or a date stands in it. */
function said(cell: Cell, instead: string): string | null {
  if (typeof cell === 'boolean') return wrong(`there is a tick in this cell. ${instead}`)
  if (typeof cell === 'object' && 'percent' in cell) return inWords(cell)
  if (typeof cell === 'object' && !('fault' in cell)) return wrong(`the spreadsheet has made a ${'day' in cell ? 'date' : 'time'} of this, ${inWords(cell)}. ${instead}`)
  if (typeof cell === 'object' && !cell.fault) return wrong('there is a formula in this cell whose result was not saved. Open the file in Excel, save it again, or write the value itself.')
  // A sum keeps traces of how a computer counts, such as 4.2000000000000455, which nobody has written and no cell shows.
  const s = typeof cell === 'object' ? cell.fault : typeof cell === 'number' ? String(Number.isInteger(cell) ? cell : Number(cell.toPrecision(12))) : (cell ?? '').split('\n').map(plainly).join('\n').trim()
  if (typeof cell === 'object' || ERROR.test(s)) wrong(`there is an error in this cell, ${s}. Write the value itself.`)
  if (ABOVE.test(s)) wrong(`“${s}” stands for the cell above. Write it out in each row.`)
  return !s || NOTHING.test(s) ? null : s
}
const words = (cell: Cell) => said(cell, typeof cell === 'boolean' ? 'Write it in words.' : 'Format the cell as text, and write it again.')
/** What visitors read. An empty cell looks forgotten, so somebody answers it, and the site would say “On request: No” or “GIA report ?”. */
function told(cell: Cell): string | null {
  const s = words(cell)
  if (s && /^yes\.?$/i.test(s)) wrong(`“${s}” does not say what. Write it out, or leave the cell empty.`)
  return s && UNSAID.test(s) ? null : s
}
export const line = (cell: Cell) => { const s = told(cell); return s && oneLine(s) }
export const lines = (cell: Cell) => told(cell)?.replace(/\n{3,}/g, '\n\n') ?? null
/** One paragraph for each line, in the form of the editor. The words are not read as anything but words. */
export function paragraphs(cell: Cell) {
  const s = told(cell), node = { format: '', indent: 0, version: 1, direction: null }
  return s && { root: { type: 'root', ...node, children: s.split(/\n+/).map((text) => ({ type: 'paragraph', ...node, textFormat: 0, children: [{ type: 'text', version: 1, text, format: 0, style: '', mode: 'normal', detail: 0 }] })) } }
}
/** A number from a paper, or from the house itself. As a number in a spreadsheet it loses its noughts, and everything behind its fifteenth figure. */
export function exactly(cell: Cell): string | null {
  if (typeof cell === 'number' ? !Number.isInteger(cell) || Math.abs(cell) >= 1e15 : typeof cell === 'string' && /^\d([.,]\d+)?E\+\d+$/i.test(cell.trim()))
    wrong('the spreadsheet has shortened this number. Format the cell as text, and type the whole number again.')
  return line(cell)
}

/**
 * A column of figures: the unit that may stand behind one, others that are turned into it (`same`) or only asked about (`other`),
 * and what to write instead of anything that is not clear. `money`: an amount below this is no amount, but something else.
 * `none`: of an amount, “nil” is 0. `time`: of “15-20 days” only the longer one can be promised.
 */
type Figures = { unit: RegExp; same?: [RegExp, number][]; other?: [RegExp, number][]; write: string; weight?: true; money?: number; time?: true; none?: true }
const figure = ({ unit, same = [], other = [], write, weight, money, time, none }: Figures) => (cell: Cell): number | null => {
  const s = said(cell, write)
  if (s === null) return null
  const unclear = (instead = write, is = 'is not clear') => wrong(`“${s}” ${is}. ${instead}`), by = (units: [RegExp, number][], word: string) => units.find(([is]) => is.test(word))?.[1]
  if (none && /^(nil|zero|none|no|free)\.?$/i.test(s)) return 0
  // An empty cell looks forgotten, so somebody writes “not known” into it.
  if (!/\d/.test(s)) unclear(`${write.slice(0, -1)}, or leave the cell empty until it is known.`, 'is not a number')
  if (money && /%|\bper ?cent\b/i.test(s)) unclear(write, 'is a percentage, and not an amount')
  const [, one, two, unitOf = ''] = (time && /^(\d+)\s*(?:-|–|to|or)\s*(\d+)\s*(\D*?)\.?$/i.exec(s)) || [], many = !unitOf || unit.test(unitOf) ? 1 : by([...same, ...other], unitOf)
  if (one && many) unclear(`Write the longer one: ${Math.max(Number(one), Number(two)) * many}.`, 'names two figures')
  const [, written = '', behind = ''] = /^([-+]?[\d.,][\d.,\s]*)(.*)$/s.exec(money ? s.replace(/^(₹|rs\.?|inr|rupees)\s*/i, '') : s) ?? []
  let n = written.trim()
  // 1,20,000 as it is written in India, and 120,000 as elsewhere, are the same amount.
  if (money && /^[-+]?\d{1,3}(([,\s]\d{2})*|([,\s]\d{3})*)[,\s]\d{3}(\.\d+)?$/.test(n)) n = n.replace(/[,\s]/g, '')
  const [, before, after] = (!money && /^(\d+),(\d+)$/.exec(n)) || []
  if (after) unclear(`Write ${before}.${after}${after.length === 3 ? ` or ${before}${after}` : ''}.`)
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(n)) unclear()
  const word = behind.trim().replace(/\.$/, ''), times = (many: number) => Number((Number(n) * many).toPrecision(12)), asked = by(other, word), turned = by(same, word)
  if (asked) unclear(`Write ${times(asked)} if that is meant.`)
  if (word && !turned && !unit.test(word)) unclear()
  // Paise have two figures, but for those that a formula has worked out.
  if (money && typeof cell === 'string' && /^[1-9]\d{0,2}\.\d{3}$/.test(n)) unclear(`Write ${n.replace('.', '')} or ${Number(n)}.`)
  if (Number(n) < 0 || (weight && !Number(n))) wrong(`“${s}” cannot be right. Leave the cell empty if it is not known.`)
  // Of labour in per cent a cell for figures may make 0.14. Taken for rupees it would leave the labour out of the price.
  if (money && Number(n) && Number(n) < money) unclear(write, money > 1 ? `looks like ${Number(n) < 1 ? times(100) : Number(n)} per cent` : 'is less than one rupee')
  return times(turned ?? 1)
}
const RUPEES: Omit<Figures, 'write'> = { none: true, unit: /^(\/[-=]|rs|inr|rupees?|₹|only|[\s.])+$/i, other: [[/^(l|lakhs?|lacs?)$/i, 100_000], [/^(cr|crores?)$/i, 10_000_000], [/^(k|thousand)$/i, 1000]] }
export const FIGURES = {
  // A pavan is eight grams where it is counted, and a little less on the scale.
  grams: figure({ unit: /^(g|gr|gms?|gram(me)?s?)$/i, other: [[/^(pavans?|pawans?|sovereigns?)$/i, 8]], write: 'Write the weight in grams, for example 4.2.', weight: true }),
  carats: figure({ unit: /^(cts?|carats?)$/i, same: [[/^cents?$/i, 0.01]], write: 'Write the weight in carats, for example 0.45.', weight: true }),
  millimetres: figure({ unit: /^mm$/i, write: 'Write the diameter in millimetres, for example 16.5.' }),
  many: figure({ unit: /^(nos?|pcs?|pieces?|stones?)$/i, write: 'Write the number of stones, for example 12.' }),
  days: figure({ unit: /^days?$/i, same: [[/^weeks?$/i, 7]], other: [[/^months?$/i, 30]], write: 'Write the number of days, for example 21.', time: true }),
  rupees: figure({ ...RUPEES, write: 'Write the whole amount in rupees, for example 120000.', money: 1 }),
}
/** The heading over the way in which the labour is reckoned. */
export const HOW_LABOUR = 'How is the labour reckoned?'
const labourWhole = figure({ ...RUPEES, write: `Choose under “${HOW_LABOUR}” what the number means, or write the amount for the whole piece in rupees, for example 11200.`, money: 100 }), labourGram = figure({ ...RUPEES, write: 'Write the rupees for each gram of gold, for example 850.', money: 1 })
const labourPercent = figure({ none: true, unit: /^(%|per ?cent|pct)$/i, write: 'Write the per cent of the gold as a figure alone, for example 14.' })
/**
 * The number of the labour. `chosen` is the way that stands in the column beside it, or nothing. Many write the way behind
 * the number, “14%” or “850 per gram”, and then it counts without the other column. Where the two say different things,
 * neither is chosen.
 */
export function labour(cell: Cell, chosen: Option | null): { n: number; by: string } | null {
  const s = said(cell, 'Write the number, for example 11200.'), no = (is: string) => wrong(`“${s}” is ${is}, and “${chosen!.label}” is chosen under “${HOW_LABOUR}”. Correct one of the two.`)
  if (s === null) return null
  const [, percent] = /^(.*?\d\s*(?:%|per ?cent|pct))(?:\s+of\s+(?:the\s+)?gold)?\.?$/i.exec(s) ?? [], [, gram] = /^(.*\d.*?)\s*(?:\/|\bper|\b(?:for )?(?:an?|each|every))\s*(?:g|gr|gms?|gram(?:me)?s?)(?:\s+of\s+(?:the\s+)?gold)?\.?$/i.exec(s) ?? []
  if (chosen && percent && chosen.value !== 'percent') no('a per cent of the gold')
  if (chosen && gram && chosen.value !== 'gram') no('for each gram')
  if (!percent && chosen?.value === 'percent' && /₹|rs|inr|rupee|lakh|\//i.test(s)) no('an amount in rupees')
  if (/^\d+,\d+\D*$/.test(percent ?? '')) wrong(`“${s}” is not clear. Write ${percent.replace(',', '.').replace(/\D*$/, '')}%.`)
  const by = percent ? 'percent' : gram ? 'gram' : (chosen?.value ?? 'amount'), n = (by === 'percent' ? labourPercent : by === 'gram' ? labourGram : labourWhole)(percent ?? gram ?? cell)
  // The sign was lost on the way from another list.
  if (by === 'percent' && !percent && n && n < 1) wrong(`“${s}” is not clear. Write ${Number((n * 100).toPrecision(12))} if that is meant.`)
  return n === null ? null : { n, by }
}

export type Option = { label: string; value: string }
export const optionsOf = (field?: FlattenedField): Option[] => ((field as { options?: (string | Option)[] } | undefined)?.options ?? []).map((o) => (typeof o === 'string' ? { label: o, value: o } : o))
/** Words that say the same as one of the admin. */
const ALSO: Record<string, string> = { ready: 'available', labgrown: 'laboratory-grown' }
/** The ways to reckon the labour, in fewer words than those of the admin. */
const WAYS: [RegExp, string][] = [[/%|per ?cent/i, 'percent'], [/\bgrams?\b|\/ ?g|\bgm/i, 'gram'], [/rupees|\brs\b|amount|whole/i, 'amount']]
/** One of the choices of the admin, by its words, however they are written. */
export function choice(cell: Cell, options: Option[], also = (s: string) => ALSO[bare(s)]): string | null {
  const s = words(cell)
  if (s === null) return null
  const other = also(s)
  return options.find((o) => [o.label, o.value].some((w) => bare(w) === bare(s)) || o.value === other)?.value ?? wrong(`“${s}” is not in the list. Choose ${orList(options.map((o) => o.label))}.`)
}
/** The purity of gold, by either of its numbers: “22K”, “916”, “18 carat (750)”. */
export const purity = (cell: Cell, options: Option[]) => choice(cell, options, (s) => { const all = s.match(/\d+/g) ?? []; return PURITIES.find((p) => all.length && all.every((n) => numbersOf(p).includes(n)))! })

export const way = (cell: Cell, options: Option[]) => choice(cell, options, (s) => WAYS.find(([is]) => is.test(s))?.[1] ?? '')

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
  // Of “2026” alone, a cell for days makes 18 July 1905. There were no such photographs then.
  if (iso < '1990') return unclear('cannot be right')
  return iso > today ? unclear('is still to come', 'Write the day on which it was taken.') : iso
}

/** What the admin itself says of a value: its limits and its rules, so that they stand in one place. */
export function askAdmin(value: unknown, field: FlattenedField | { validate: unknown }, written: Cell, config: SanitizedConfig, beside: Record<string, unknown> = {}) {
  const { min, max, validate } = field as { min?: number; max?: number; validate?: Validate }, no = (says: string) => wrong(`“${inWords(written)}” cannot be entered. ${says}`)
  if (typeof value === 'number' && ((min !== undefined && value < min) || (max !== undefined && value > max))) no(max === undefined ? `Write a number, at least ${min}.` : `Write a number from ${min} to ${max}.`)
  // The rules that Payload brings along want these things too, and have nothing to say here: the kind of the value and its limits are known.
  const says = validate?.(value, { ...field, data: beside, siblingData: beside, req: { payload: { config }, t: String } } as never)
  if (typeof says === 'string') no(says)
}
