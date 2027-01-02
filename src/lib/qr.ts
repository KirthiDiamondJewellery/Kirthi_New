/**
 * A picture that a phone can scan (ISO/IEC 18004), for the key of an authenticator app. It is drawn here because the key is
 * in it: no other program and no other site gets to see it. It takes any text, in the smallest of the forty sizes that
 * holds it, and can be read although a seventh of it is dirty (level M).
 */

/** For each size: into how many blocks the bytes are cut, and how many of each block are there to mend the others. */
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]
const MENDING = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28]

/** The eight patterns. One of them is laid over the content, so that no large plain spaces are left in it. */
const PATTERNS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

const count = (n: number) => Array.from({ length: n }, (_, i) => i)
const bit = (word: number, i: number) => ((word >>> i) & 1) === 1
const inBits = (n: number, length: number) => n.toString(2).padStart(length, '0')

/** Two bytes multiplied in the field in which the mending bytes are worked out. */
const times = (a: number, b: number) => count(8).reverse().reduce((z, i) => (z << 1) ^ ((z >>> 7) * 0x11d) ^ (bit(b, i) ? a : 0), 0)
/** What is left when the bytes are divided by the product of (x - 2^i) for each i below `n`. */
function mending(bytes: number[], n: number): number[] {
  let by: number[] = count(n).map((i) => (i === n - 1 ? 1 : 0)), root = 1
  for (let i = 0; i < n; i++, root = times(root, 2)) by = by.map((c, j) => times(c, root) ^ (by[j + 1] ?? 0))
  return bytes.reduce((left, byte) => { const lead = byte ^ left[0]; return by.map((c, j) => (left[j + 1] ?? 0) ^ times(c, lead)) }, count(n).map(() => 0))
}
/** A number with some bits behind it by which a reader notices that it was read wrongly. */
const checked = (n: number, by: number, bits: number) => (n << bits) | count(bits).reduce((rest) => (rest << 1) ^ ((rest >>> (bits - 1)) * by), n)

/** How many bytes a size holds, those for mending among them: every square that is not a mark of some kind. */
function room(size: number): number {
  const n = Math.floor(size / 7) + 2, marks = size === 1 ? 0 : (25 * n - 10) * n - 55 + (size > 6 ? 36 : 0)
  return ((16 * size + 128) * size + 64 - marks) >> 3
}
/** The bytes as they go into the picture. */
function dealt(text: string, size: number): number[] {
  const bytes = [...new TextEncoder().encode(text)], blocks = BLOCKS[size - 1], mend = MENDING[size - 1], all = room(size), own = all - blocks * mend
  // That bytes follow, how many, the bytes, and the end. What is left over is filled up with two bytes in turns.
  const content = `0100${inBits(bytes.length, size < 10 ? 8 : 16)}${bytes.map((b) => inBits(b, 8)).join('')}0000`.match(/.{8}/g)!.map((b) => parseInt(b, 2))
  for (let fill = 0xec; content.length < own; fill ^= 0xec ^ 0x11) content.push(fill)
  // Cut into blocks, the last of which may be one byte longer, and dealt out in turns: a scratch then takes a little of each.
  const short = blocks - (all % blocks), length = Math.floor(own / blocks)
  const cut = count(blocks).map((i) => { const from = i * length + Math.max(0, i - short); return content.slice(from, from + length + (i < short ? 0 : 1)) })
  const mends = cut.map((block) => mending(block, mend))
  return [...count(length + 1).flatMap((i) => cut.map((b) => b[i])), ...count(mend).flatMap((i) => mends.map((b) => b[i]))].filter((b) => b !== undefined)
}

/** How hard a picture is to read: long lines and squares of one colour, what looks like one of the corners, and more of one colour than of the other. */
function hardness(dark: boolean[][]): number {
  const lines = [...dark, ...dark.map((_, x) => dark.map((row) => row[x]))].map((line) => line.map(Number).join(''))
  const long = lines.flatMap((l) => l.match(/0{5,}|1{5,}/g) ?? []).reduce((sum, run) => sum + run.length - 2, 0)
  const corners = lines.reduce((sum, l) => sum + [...`0000${l}0000`.matchAll(/(?=00001011101|10111010000)/g)].length, 0)
  const squares = dark.slice(1).reduce((sum, row, y) => sum + row.filter((on, x) => x > 0 && on === row[x - 1] && on === dark[y][x] && on === dark[y][x - 1]).length, 0)
  return long + 40 * corners + 3 * squares + 10 * Math.floor(Math.abs(dark.flat().filter(Boolean).length / dark.length ** 2 - 0.5) * 20)
}

/** The rows of the picture, each square dark or not. The pattern can be named, so that a test can look at all eight. */
export function qr(text: string, pattern?: number): boolean[][] {
  const length = new TextEncoder().encode(text).length
  const size = 1 + BLOCKS.findIndex((blocks, i) => room(i + 1) - blocks * MENDING[i] >= length + (i < 9 ? 2 : 3)), width = 17 + 4 * size
  if (!size) throw new Error('This text is too long for a picture.')
  const dark = count(width).map(() => count(width).map(() => false)), fixed = dark.map((row) => [...row])
  const set = (x: number, y: number, on: boolean) => { if (dark[y]?.[x] !== undefined) { dark[y][x] = on; fixed[y][x] = true } }
  const square = (x: number, y: number, reach: number, plain: number[]) => { for (const dy of count(2 * reach + 1)) for (const dx of count(2 * reach + 1)) set(x + dx - reach, y + dy - reach, !plain.includes(Math.max(Math.abs(dx - reach), Math.abs(dy - reach)))) }

  // What is the same in every picture of this size: two dotted lines, the three corners, and small squares that show how the picture is bent.
  for (const i of count(width)) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [x, y] of [[3, 3], [width - 4, 3], [3, width - 4]]) square(x, y, 4, [2, 4])
  const n = Math.floor(size / 7) + 2, step = size === 32 ? 26 : Math.ceil((width - 13) / (n * 2 - 2)) * 2
  const at = size === 1 ? [] : [6, ...count(n - 1).map((i) => width - 7 - (n - 2 - i) * step)], end = width - 7
  for (const x of at) for (const y of at) if (![[6, 6], [6, end], [end, 6]].some(([a, b]) => a === x && b === y)) square(x, y, 2, [1])
  // Which level and pattern it has, and from the seventh on which size it is. Each stands there twice.
  const name = (mask: number) => {
    const word = checked(mask, 0x537, 10) ^ 0x5412
    for (const i of count(15)) {
      set(8, i < 6 ? i : i < 8 ? i + 1 : width - 15 + i, bit(word, i))
      set(i < 8 ? width - 1 - i : i === 8 ? 7 : 14 - i, 8, bit(word, i))
    }
    set(8, width - 8, true)
  }
  name(0)
  if (size > 6) for (const i of count(18)) for (const turned of [false, true]) { const place = [width - 11 + (i % 3), Math.floor(i / 3)]; set(place[turned ? 1 : 0], place[turned ? 0 : 1], bit(checked(size, 0x1f25, 12), i)) }

  // The content runs around all that, in columns two squares wide from the right to the left, up and down in turns.
  const bits = dealt(text, size).map((b) => inBits(b, 8)).join('')
  let next = 0
  for (let right = width - 1; right > 0; right -= right === 8 ? 3 : 2) for (const i of count(width)) for (const x of [right, right - 1]) {
    const y = (right + 1) & 2 ? i : width - 1 - i
    if (!fixed[y][x]) dark[y][x] = bits[next++] === '1'
  }
  const under = (mask: number) => { name(mask); return dark.map((row, y) => row.map((on, x) => on !== (!fixed[y][x] && PATTERNS[mask](x, y)))) }
  if (pattern !== undefined) return under(pattern)
  const all = PATTERNS.map((_, mask) => under(mask)), points = all.map(hardness)
  return all[points.indexOf(Math.min(...points))]
}

/** The dark squares as the path of a drawing in which each is one unit wide. */
export const qrPath = (rows: boolean[][]) => rows.flatMap((row, y) => [...row.map(Number).join('').matchAll(/1+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('')
