import { figures, fullNumber, plain } from './contact'

/** What was typed, told apart. `asOne` is the name the way somebody writes it in one word. What stands in too many names is left `aside`. */
export type Sought = { words: string[]; asOne: string; numbers: string[]; addresses: string[]; aside: string[] }

const TITLE = /^(and|mr|mrs|ms|miss|dr|smt|shri|sri)$/i
const MUCH = 'This is more than a name, a number and an address. Look for one person at a time.'

/**
 * What is compared of a number is how it ends: ten figures, which is a whole number in India. In the Gulf it has fewer, and
 * is written without its country code there, so of a number from abroad it is eight. A zero in front is dialled only
 * inside a country and stands in no number that begins with its code.
 */
const ending = (run: string, all: string) => { const full = fullNumber(run); return full && !full.startsWith('91') ? full.slice(-8) : all.slice(-10).replace(/^0+(?=\d{6})/, '') }

/** Reads what was typed, or says what to type instead. An address has an @, a telephone number has six figures or more, and the rest is a name. */
export function understood(typed: string): Sought | string {
  if (typed.length > 200) return MUCH
  const numbers: string[] = [], addresses: string[] = []
  let two = false
  const rest = plain(typed)
    .replace(/[\p{L}\p{N}._%+'-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, (address) => { addresses.push(address); return ' ' })
    .replace(/\+?\(?\d(?:[\s()./-]*\d)*/g, (run) => {
      const all = figures(run)
      if (all.length < 6) return run
      if (all.length > 15) two = true
      numbers.push(ending(run, all))
      return ' '
    })
  if (two) return 'These are too many figures for one number. Put a comma between two numbers.'
  const all = [...new Set(rest.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean))]
  if (rest.split(/\s+/).filter(Boolean).length > 8) return MUCH
  const real = all.filter((w) => !TITLE.test(w)), short = (real.length ? real : all).filter((w) => w.length === 2), long = (real.length ? real : all).filter((w) => w.length > 2)
  const words = long.length ? long : short
  if (!words.length && !numbers.length && !addresses.length) return all.length ? 'One letter is not enough to look for somebody. Type the name as it is written.' : 'Type a name, a number or an e-mail address.'
  return { words, asOne: real.length > 1 ? real.join('') : '', numbers, addresses, aside: all.filter((w) => !words.includes(w)) }
}

/** Every Latin letter that has an accent, by the letter beneath it. */
const ACCENTED: Record<string, string> = {}
for (let c = 0xc0; c < 0x1f00; c = c === 0x24f ? 0x1e00 : c + 1) {
  const letter = String.fromCharCode(c), beneath = letter.normalize('NFD')[0].toLowerCase()
  if (/[a-z]/.test(beneath)) ACCENTED[beneath] = (ACCENTED[beneath] ?? '') + letter
}
/** Where the figures of a script begin: Latin, the two Arabic ones, Devanagari, Malayalam. */
const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0xd66]
/** An accent that stands behind its letter, as in the file names of a Mac, and signs nobody sees. */
const UNSEEN = '[\u00ad\u0300-\u036f\u200b-\u200f\ufeff]*'
const LETTERS = 'A-Za-z\u00c0-\u024f\u0370-\u0963\u0970-\u1fff\u2c00-\ud7ff'

/**
 * One sign, in every way it is written. A pattern made of these means the same to the database and to JavaScript: it
 * needs no notion of its own of what a capital is, and nothing in it is a sign with a meaning, whatever somebody typed.
 */
function sign(typed: string): string {
  const beneath = typed.normalize('NFD')[0].toLowerCase()
  if (/[a-z]/.test(beneath)) return `[${beneath}${beneath.toUpperCase()}${ACCENTED[beneath] ?? ''}]`
  if (/\d/.test(typed)) return `[${ZEROS.map((zero) => String.fromCharCode(zero + Number(typed))).join('')}]`
  const both = [...new Set([typed.toLowerCase(), typed.toUpperCase()])]
  // Some signs are two for JavaScript, and some become two as a capital. They cannot stand in brackets.
  return both.every((c) => c.length === 1) ? `[${both.join('')}]` : `(?:${both.join('|')})`
}
const standing = (pattern: string, among: string) => `(?<![${among}])${pattern}(?![${among}])`
/** A short name stands in too many words, as “Anu” does in “January”, and a few figures in too many numbers. */
const word = (typed: string) => {
  const pattern = [...typed].map((c) => sign(c) + UNSEEN).join('')
  return /^\d+$/.test(typed) ? standing(pattern, '0-9') : typed.length < 4 ? standing(pattern, LETTERS) : pattern
}
/** Between two figures up to three other signs, and behind the last none: what is compared is how a number ends. */
const number = (typed: string) => `${[...typed].map(sign).join('[^0-9]{0,3}')}(?![0-9])`
const address = (typed: string) => `(?<![0-9A-Za-z._%+-])${[...typed].map(sign).join('')}(?![0-9A-Za-z-]|[.][0-9A-Za-z])`

/**
 * Says which parts of what was typed a text holds, as bits, so that the boxes of an entry can be put together. All words
 * of a name have to be there, wherever in the entry they stand. A number or an address is enough by itself, and it alone
 * says surely that it is this person.
 */
export function finder({ words, asOne, numbers, addresses }: Sought) {
  const certain = [...numbers.map(number), ...addresses.map(address)]
  const patterns = [...words.map(word), ...(asOne ? [word(asOne)] : []), ...(certain.length ? [certain.map((c) => `(?:${c})`).join('|')] : [])]
  const read = patterns.map((p) => new RegExp(p))
  const name = 2 ** words.length - 1, sure = certain.length ? 2 ** (patterns.length - 1) : 0, alone = (asOne ? 2 ** words.length : 0) + sure
  return {
    patterns, any: patterns.map((p) => `(?:${p})`).join('|'), name, alone,
    bits: (text: string) => read.reduce((bits, r, i) => bits + (r.test(text) ? 2 ** i : 0), 0),
    enough: (bits: number) => Boolean(bits & alone) || (name > 0 && (bits & name) === name),
    sure: (bits: number) => Boolean(bits & sure),
  }
}
export type Finder = ReturnType<typeof finder>
