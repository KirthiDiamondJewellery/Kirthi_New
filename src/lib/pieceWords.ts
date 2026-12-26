import type { Piece } from '@/payload-types'
import { PURITIES, purityInWords, USUAL_PURITY } from './pricing'
import { andList, oneLine } from './text'

/** The words of a piece on its page. Many hands write them into the boxes of the admin, each in its own way. */

/** The carats and the thousandths of a purity, such as 18 and 750. */
export const numbersOf = (purity: (typeof PURITIES)[number]) => purityInWords(purity)!.match(/\d+/g)!
const inMetal = (purity: (typeof PURITIES)[number]) => { const [carat, fine] = numbersOf(purity); return new RegExp(`(\\bof )?\\b(${carat}(\\s*([/,&+-]|and|or)\\s*\\d\\d)*[\\s-]?(k|kt|ct|carats?|karats?)|${fine})\\b`, 'gi') }
/** The purities that the name of a metal speaks of: “22kt gold”, “18 and 22 carat gold”, “750 gold”. */
export const puritiesIn = (metal: string) => PURITIES.filter((p) => inMetal(p).test(metal))
export const capital = (s: string) => s.replace(/^\p{L}/u, (c) => c.toUpperCase())
/**
 * “22k gold” beside 22 carat says it twice, so it becomes “Gold, 22 carat (916)”. The purity that the admin has chosen
 * beforehand counts only beside a weight of gold: without one, nobody may have looked at it.
 */
export function metalInWords({ metal, goldPurity, goldWeight }: Pick<Piece, 'metal' | 'goldPurity' | 'goldWeight'>): string {
  const purity = (goldWeight ?? 0) > 0 || goldPurity !== USUAL_PURITY ? purityInWords(goldPurity) : null, named = puritiesIn(metal ?? '')
  if (!metal || !purity || named.length > 1) return metal || purity || ''
  const rest = named.includes(goldPurity as never) ? capital(oneLine(metal.replace(inMetal(goldPurity as never), '').replace(/\(\W*\)/g, '').replace(/\s+(?=[,;])/g, '')).replace(/^[^\p{L}]+|[^\p{L})]+$/gu, '')) : metal
  return [rest, purity].filter(Boolean).join(', ')
}

/** Stones, colours and cuts that are nobody's name. In a line they stand in small letters, and “South Sea” and “Asscher” as they are. */
const COMMON = new Set(`diamond ruby rubies emerald sapphire pearl bead coral opal garnet topaz amethyst citrine peridot spinel tourmaline tanzanite aquamarine turquoise moonstone onyx jade zircon quartz moissanite hessonite cat eye agate carnelian alexandrite lapis lazuli stone solitaire
  black white yellow pink blue green red brown grey orange purple violet golden cream champagne cognac fancy light dark natural cultured freshwater seed star uncut
  round brilliant oval pear marquise princess cushion radiant heart baguette taper tapered trillion trilliant briolette cabochon rose square rectangular hexagonal octagonal step mixed single full old drop button baroque melon carved faceted plain cut shape shaped and with of`.split(/\s+/))
/** Work of India that has a capital on every page of the site. */
const NAMED: Record<string, string> = { polki: 'Polki', kundan: 'Kundan', jadau: 'Jadau' }
const inLine = (s: string) => s.replace(/\p{L}+(['’]s\b)?/giu, (word) => { const w = word.toLowerCase(); return NAMED[w] ?? (COMMON.has(w) || COMMON.has(w.replace(/['’]?s$/, '')) ? w : word) })
/** “22 × round brilliant diamond”, “South Sea pearl”. */
export function stoneInWords({ count, shape, type }: Pick<NonNullable<Piece['stones']>[number], 'count' | 'shape' | 'type'>): string {
  const words = inLine([shape, type].filter(Boolean).join(' '))
  return count && count > 1 ? `${count} × ${words}` : capital(words)
}
/** Two places behind the point, as on every tag: a third one only where it was weighed. */
export const caratsInWords = (carat: number) => `${Number(carat.toFixed(2)) === carat ? carat.toFixed(2) : carat} ct`
/** What somebody writes into a box where there is nothing to say, or where it is not known yet. No visitor reads it. */
export const UNSAID = /^(no|none|nil|nothing|not known|unknown|\?+)\.?$/i
/** “Heated, Colour F, Clarity VS1, Cut Excellent, Prong setting”: each fact with a capital, and “prong”, “Prong setting” and “PRONG SET” as one setting. */
export function factsInWords({ treatment, colour, clarity, cut, setting }: Pick<NonNullable<Piece['stones']>[number], 'treatment' | 'colour' | 'clarity' | 'cut' | 'setting'>): string {
  const told = (s: string) => (UNSAID.test(s) ? '' : capital(s === s.toUpperCase() ? s.toLowerCase() : s).replace(/\b(hpht|cvd)\b/gi, (w) => w.toUpperCase())), set = told(oneLine((setting ?? '').replace(/\s*\bset(ting)?s?\s*$/i, '').replace(/\bpave\b/i, 'pavé')))
  return [told(oneLine(treatment)), colour && `Colour ${colour}`, clarity && `Clarity ${clarity}`, cut && `Cut ${cut}`, set && `${set} setting`].filter(Boolean).join(', ')
}
/** Polki is a diamond that is not cut. */
export const isDiamond = (stone?: string | null) => /diamond|\bpolkis?\b/i.test(stone ?? '')

/** What makes a number the same one, however it is written: with a blank or a hyphen in it, or in small letters. */
export const signsOf = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** The numbers of the reports that stand in one box. One that has a stroke or an “and” in itself stays one. */
export function reportsIn(written?: string | null): string[] {
  const parts = (written ?? '').split(/\s*[,;\n]\s*|\s+(?:and|&|\/|\+)\s+/i).map((s) => s.trim()).filter(Boolean)
  return parts.length > 1 && parts.every((s) => /\d/.test(s) && signsOf(s).length > 4) ? parts : [written?.trim() ?? ''].filter(Boolean)
}
/** “GIA reports 2216549871 and 2216549872”. Of a laboratory that the admin does not list, the name stands in front of the number. */
export function reportInWords({ certificateLab: lab, certificateNumber }: Pick<Piece, 'certificateLab' | 'certificateNumber'>): string {
  const listed = lab === 'Other' ? null : lab, numbers = reportsIn(certificateNumber).map((n) => (listed && n.toUpperCase().startsWith(listed) ? n.slice(listed.length).replace(/^[\s:.-]+/, '') : n)), word = numbers.length > 1 ? 'reports' : 'report'
  return !listed && !numbers.length ? 'Grading report' : [listed ? `${listed} ${word}` : capital(word), andList(numbers)].filter(Boolean).join(' ')
}
