import { figures, fullNumber, plain } from './contact'

/**
 * What was typed, told apart. `asOne` is the name the way somebody writes it in one word, `numbers` are whole ones, `ends`
 * how these look without their country or area code, and `parts` what is no whole number. An end or a part can stand in the
 * number of somebody else too. What says nothing of who it is, or stands in too many names, is left `aside`.
 */
export type Sought = { words: string[]; asOne: string; numbers: string[]; ends: string[]; parts: string[]; addresses: string[]; aside: string[] }

/** What stands before a name and is no part of it: a title, or the name of a box, as in a mail about a request. */
const BEFORE = /^(and|mr|mrs|ms|miss|dr|doctor|prof|professor|adv|advocate|rev|capt|captain|col|colonel|maj|major|smt|shri|sri|ശ്രീ|ശ്രീമതി|ഡോ|name|contact|phone|telephone|tel|ph|mobile|mob|number|e?mail|whatsapp|sent|typed)$/i
const MUCH = 'This is more than a name, a number and an address. Look for one person at a time.'

/**
 * What is compared of a number is how it ends: ten figures, which is a whole number in India. One from abroad has a length
 * of its own, so it is whole only with its country code. At home nobody writes the code of the country or the area, and
 * then its last eight or seven figures are all there is. A zero in front is dialled only inside a country and stands in no
 * number that begins with its code.
 */
function compared(run: string): Partial<Record<'numbers' | 'ends' | 'parts', string>> {
  const full = fullNumber(run), all = figures(run), bare = (/^\(?(\+|00)/.test(run) ? all.replace(/^0*91(?=\d{6})/, '') : all).replace(/^0+(?=\d{6})/, '')
  const ten = full?.startsWith('91') ? full.slice(2) : !run.startsWith('+') && bare.length === 10 ? bare : ''
  if (ten) return { numbers: ten, ...(/^[1-5]/.test(ten) ? { ends: ten.slice(-7) } : {}) }
  return full ? { numbers: full, ends: full.slice(-8) } : { parts: bare.slice(-10) }
}

/** Reads what was typed, or says what to type instead. An address has an @, a telephone number has six figures or more, and the rest is a name. */
export function understood(typed: string): Sought | string {
  if (typed.length > 200) return MUCH
  const numbers: string[] = [], ends: string[] = [], parts: string[] = [], addresses: string[] = [], kinds = { numbers, ends, parts }
  let two = false
  const rest = plain(typed)
    .replace(/[\p{L}\p{N}._%+'-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, (address) => { addresses.push(address); return ' ' })
    .replace(/\+?\(?\d(?:[\s()./\p{Pd}\u2212]*\d)*/gu, (run) => {
      const { length } = figures(run)
      if (length < 6) return run
      if (length > 15) two = true
      for (const [kind, n] of Object.entries(compared(run))) kinds[kind as keyof typeof kinds].push(n)
      return ' '
    })
  if (two) return 'These are too many figures for one number. Put a comma between two numbers.'
  const all = [...new Set(rest.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean))]
  if (rest.split(/\s+/).filter(Boolean).length > 8) return MUCH
  const noNumber = !numbers.length && !parts.length && !addresses.length, real = all.filter((w) => !BEFORE.test(w)), kept = real.length || !noNumber ? real : all
  const long = kept.filter((w) => w.length > 2), words = long.length ? long : kept.filter((w) => w.length === 2)
  if (noNumber && all.length && all.every((w) => /^\d+$/.test(w))) return 'Type at least six figures of a number. Fewer stand in the numbers of too many others.'
  if (!words.length && noNumber) return all.length ? 'One letter is not enough to look for somebody. Type the name as it is written.' : 'Type a name, a number or an e-mail address.'
  return { words, asOne: real.length > 1 ? real.join('') : '', numbers, ends, parts, addresses, aside: all.filter((w) => !words.includes(w)) }
}

/** The letter beneath an accent, or beneath a stroke, which is no accent for a computer. */
const without = (letter: string) => { const [first] = letter.normalize('NFD').toLowerCase(); return ({ ø: 'o', đ: 'd', ł: 'l', ħ: 'h', ı: 'i' } as Record<string, string>)[first] ?? first }
/** Every Latin letter that has one, by the letter beneath it. */
const ACCENTED: Record<string, string> = {}
for (let c = 0xc0; c < 0x1f00; c = c === 0x24f ? 0x1e00 : c + 1) {
  const letter = String.fromCharCode(c), beneath = without(letter)
  if (/[a-z]/.test(beneath)) ACCENTED[beneath] = (ACCENTED[beneath] ?? '') + letter
}
/** Where the figures of a script begin: Latin, the two Arabic ones, Devanagari, Malayalam. */
const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0xd66]
/** An accent that stands behind its letter, as in the file names of a Mac, and signs nobody sees. */
const UNSEEN = '[\u00ad\u0300-\u036f\u200b-\u200f\ufeff]*'
const LETTERS = 'A-Za-z\u00c0-\u024f\u0370-\u0963\u0970-\u1fff\u2c00-\ud7ff'
/** What can stand between two parts of a name: a space, a dot, an apostrophe, a dash. */
export const BETWEEN = `[^${LETTERS}0-9]`
/**
 * The six letters that close a syllable in Malayalam. Each is one sign, or the full letter with a mark behind it, as older
 * keyboards write it. Before an ending only the full letter is left: നായർ, നായരുടെ.
 */
const CLOSING = ['ൺണ', 'ൻന', 'ർരറ', 'ൽല', 'ൾള', 'ൿക'], MARK = '\u0d4d'

/**
 * One sign, in every way it is written. A pattern made of these means the same to the database and to JavaScript: it
 * needs no notion of its own of what a capital is, and nothing in it is a sign with a meaning, whatever somebody typed.
 */
function sign(typed: string): string {
  const beneath = without(typed), closing = CLOSING.find((letters) => typed === letters[0] || (typed[1] === MARK && letters.includes(typed[0])))
  if (closing) return `[${closing}]${UNSEEN}${MARK}?`
  if (/[a-z]/.test(beneath)) return `[${beneath}${beneath.toUpperCase()}${ACCENTED[beneath] ?? ''}]`
  if (/\d/.test(typed)) return `[${ZEROS.map((zero) => String.fromCharCode(zero + Number(typed))).join('')}]`
  // Some vowels of Malayalam are two signs in the name of a file from a Mac, and one is written in an older and a newer way.
  const ways = [...new Set('\u0d4c\u0d57'.includes(typed) ? ['\u0d4c', '\u0d46\u0d57', '\u0d57'] : [typed.toLowerCase(), typed.toUpperCase(), typed.normalize('NFD')])]
  // Some signs are two for JavaScript, and some become two as a capital. They cannot stand in brackets.
  return ways.every((c) => c.length === 1) ? `[${ways.join('')}]` : `(?:${ways.join('|')})`
}
const standing = (pattern: string, among: string) => `(?<![${among}])${pattern}(?![${among}])`
/** The signs of a word one by one, a letter of Malayalam and the mark behind it as one. */
const signsOf = (typed: string) => typed.match(/[ണനരറലളക]\u0d4d|[^]/gu)!.map((s) => sign(s) + UNSEEN)
/**
 * A short name stands in too many words, as “Anu” does in “January”, and a few figures in too many numbers. In the scripts of
 * India endings are written onto a name, so there it only has to begin a word. A longer one may also be written as two,
 * as “Unni Krishnan”, but only where it stands alone, or “Kumaran” would be found in “Kumar and”.
 */
const word = (typed: string) => {
  const signs = signsOf(typed), pattern = signs.join('')
  const alone = (p: string) => (/\p{Script=Latin}/u.test(typed) ? standing(p, LETTERS) : `(?<![${LETTERS}])${p}`)
  if (/^\d+$/.test(typed)) return standing(pattern, '0-9')
  return typed.length < 4 ? alone(pattern) : typed.length < 5 || typed.length > 40 ? pattern : `${pattern}|${alone(signs.join(`${BETWEEN}{0,3}`))}`
}
/** How a longer word begins, whichever way it is written. This is quickly looked for, and only where it stands the whole word is. */
const beginning = (typed: string) => (typed.length < 5 ? word(typed) : signsOf(typed).slice(0, 4).join(`${BETWEEN}*`))
/** Between two figures up to three other signs. */
const number = (typed: string) => [...typed].map(sign).join('[^0-9]{0,3}')
/** Behind the last figure none: what is compared of a whole number is how it ends. */
const ending = (typed: string) => `${number(typed)}(?![0-9])`
/** What stands behind a plus is a word of the writer's own. The mailbox is the same with it and without. */
const address = (typed: string) => {
  const [name, at] = typed.match(/^(.+?)(?:\+.*)?(@.+)$/)!.slice(1).map((part) => [...part].map(sign).join(''))
  return `(?<![0-9A-Za-z._%+-])${name}(?:[+][0-9A-Za-z._%+-]*)?${at}(?![0-9A-Za-z-]|[.][0-9A-Za-z])`
}

/**
 * Says which parts of what was typed a text holds, as bits, so that the boxes of an entry can be put together. All words
 * of a name have to be there, wherever in the entry they stand. A number or an address is enough by itself, and only a
 * whole one says surely that it is this person.
 */
export function finder({ words, asOne, numbers, ends, parts, addresses }: Sought) {
  const either = (some: string[]) => (some.length ? [some.map((p) => `(?:${p})`).join('|')] : []), certain = either([...numbers.map(ending), ...addresses.map(address)])
  const names = [...words, ...(asOne ? [asOne] : [])], others = [...either([...ends.map(ending), ...parts.map(number)]), ...certain], patterns = [...names.map(word), ...others]
  const read = patterns.map((p) => new RegExp(p))
  const name = 2 ** words.length - 1, inOne = asOne ? 2 ** words.length : 0, sure = certain.length ? 2 ** (patterns.length - 1) : 0, alone = 2 ** patterns.length - 2 ** words.length
  return {
    patterns, any: either(patterns)[0], first: either([...new Set([...names.map(beginning), ...others])])[0], name, alone,
    bits: (text: string) => read.reduce((bits, r, i) => bits + (r.test(text) ? 2 ** i : 0), 0),
    enough: (bits: number) => Boolean(bits & alone) || (name > 0 && (bits & name) === name),
    sure: (bits: number) => Boolean(bits & sure),
    /** Whether all of the name is there. It is, when none was typed. */
    named: (bits: number) => Boolean(bits & inOne) || (bits & name) === name,
  }
}
export type Finder = ReturnType<typeof finder>
