import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { appLink } from '@/lib/oneTimeCode'
import { qr, qrPath } from '@/lib/qr'

const drawn = (rows: boolean[][]) => rows.map((row) => row.map((on) => (on ? '#' : '.')).join(''))

/** Reads a picture back, the way a phone does once it has found the corners: which pattern lies over it, the bytes in their order, and what they say. For the sizes 1 to 9 and with one length of block. */
function read(rows: boolean[][], blocks: number, mend: number): string {
  const width = rows.length, size = (width - 17) / 4, at = size === 1 ? [] : size < 7 ? [6, width - 7] : [6, (width - 1) / 2, width - 7]
  // Three of the fifteen squares around the first corner name the pattern, once the fixed word is taken off.
  const pattern = [10, 11, 12].map((i, n) => Number(rows[8][14 - i]) << n).reduce((a, b) => a | b) ^ 0b101
  const over = [(x: number, y: number) => (x + y) % 2, (_: number, y: number) => y % 2, (x: number) => x % 3, (x: number, y: number) => (x + y) % 3, (x: number, y: number) => ((x / 3) | 0) + ((y / 2) | 0) & 1, (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3), (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2][pattern]
  const corner = (x: number, y: number) => (x < 9 && y < 9) || (x > width - 9 && y < 9) || (x < 9 && y > width - 9)
  const mark = (x: number, y: number) => at.some((a) => at.some((b) => Math.abs(a - x) < 3 && Math.abs(b - y) < 3 && ![[6, 6], [6, width - 7], [width - 7, 6]].some(([c, d]) => a === c && b === d)))
  const named = (x: number, y: number) => size > 6 && ((x < 6 && y > width - 12) || (y < 6 && x > width - 12))
  let bits = ''
  for (let right = width - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--
    for (let i = 0; i < width; i++) for (const x of [right, right - 1]) {
      const y = up ? width - 1 - i : i
      if (x !== 6 && y !== 6 && !corner(x, y) && !mark(x, y) && !named(x, y)) bits += rows[y][x] !== (over(x, y) === 0) ? '1' : '0'
    }
  }
  const bytes = bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)), own = bytes.length / blocks - mend
  // A block without a fault gives nothing but noughts when it is worked out at the first powers of two.
  const log = Array(256).fill(0) as number[], power: number[] = []
  for (let i = 0, v = 1; i < 255; i++, v = v < 128 ? v * 2 : (v * 2) ^ 0x11d) { power.push(v); log[v] = i }
  const times = (a: number, b: number) => (a && b ? power[(log[a] + log[b]) % 255] : 0)
  const block = (b: number) => Array.from({ length: own + mend }, (_, i) => bytes[i * blocks + b])
  for (let b = 0; b < blocks; b++) for (let i = 0; i < mend; i++) expect(block(b).reduce((sum, byte) => times(sum, power[i]) ^ byte, 0)).toBe(0)
  const content = Array.from({ length: blocks }, (_, b) => block(b).slice(0, own)).flat().map((b) => b.toString(2).padStart(8, '0')).join('')
  expect(content.slice(0, 4)).toBe('0100')
  const length = parseInt(content.slice(4, 12), 2)
  return Buffer.from(content.slice(12, 12 + 8 * length).match(/.{8}/g)!.map((b) => parseInt(b, 2))).toString()
}

describe('the picture to scan', () => {
  it('is square for square what another program draws', () => {
    expect(drawn(qr('Kirthi', 3))).toEqual([
      '#######.#.#.#.#######', '#.....#.#..#..#.....#', '#.###.#..#....#.###.#', '#.###.#.#..##.#.###.#', '#.###.#.......#.###.#', '#.....#...#...#.....#', '#######.#.#.#.#######',
      '........###..........', '#.##.###.#....#..#.##', '..#.#...##..#..#....#', '##.#..#...#.#####..##', '#.###..#..#.##...#..#', '....#.#.#..#.#..##..#', '........###..#...#..#',
      '#######.#....##.#.#..', '#.....#.#######..##.#', '#.###.#..#.#..#.#.###', '#.###.#.#.#..#...#.#.', '#.###.#.#..#.#....#..', '#.....#....##.#.....#', '#######.#####.....#..',
    ])
  })
  // On 26 December 2026 all forty sizes, each with the shortest and the longest text it holds and with all eight patterns, were
  // compared with the program for such pictures that npm brings along. These are sums over what that one draws.
  it.each([[2, 0, 26, 'f841194001746a3b'], [6, 1, 106, '65390386c096730d'], [7, 2, 122, '69756041c7fab29f'], [9, 4, 180, '45842a405037562a'], [10, 5, 213, 'ea2920c5b8a61449'], [14, 6, 362, '31e0417b36157a1a'], [22, 7, 779, 'f3dbc19f01c6cd27'], [32, 0, 1538, 'cd48dbac32ae4666'], [40, 3, 2331, '6552308bf1402f53']])('is so in size %i with pattern %i, filled to the last byte', (size, pattern, length, sum) => {
    const rows = qr('0123456789'.repeat(400).slice(0, length), pattern)
    expect(rows).toHaveLength(17 + 4 * size)
    expect(createHash('sha256').update(drawn(rows).join('')).digest('hex').slice(0, 16)).toBe(sum)
  })
  it('says what was put into it', () => {
    const link = appLink('Kirthi admin', 'somebody@test.invalid', Buffer.from('12345678901234567890'))
    expect(read(qr(link), 4, 18)).toBe(link)
    for (let pattern = 0; pattern < 8; pattern++) expect(read(qr('മലയാളം, é', pattern), 1, 16)).toBe('മലയാളം, é')
  })
  it('is refused for a text that no size can hold, instead of being cut', () => {
    expect(() => qr('x'.repeat(2332))).toThrow('too long')
  })
  it('becomes one path in which every dark square is covered', () => {
    const rows = qr('Kirthi', 3), covered = rows.map((row) => row.map(() => false))
    for (const [, x, y, n] of qrPath(rows).matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let i = 0; i < Number(n); i++) covered[Number(y)][Number(x) + i] = true
    expect(covered).toEqual(rows)
  })
})
