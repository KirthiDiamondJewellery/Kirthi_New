import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

/** Side of the squares a picture is compared in. A page is tall: one missing photograph is lost in a share of the whole, not in its own square. */
const TILE = 40

/**
 * How far two pictures of the same size are apart: the share of points that differ, and the square in which most do.
 * The sensitivity is the one that notices a photograph that has stayed blurred. At half of it a whole page of them passed as unchanged.
 */
export function difference(a: PNG, b: PNG) {
  const { width, height } = a, diff = new PNG({ width, height })
  const share = pixelmatch(a.data, b.data, diff.data, width, height, { threshold: 0.1 }) / (width * height)
  const squares = new Map<string, number>()
  // pixelmatch paints what differs in pure red.
  for (let i = 0; i < diff.data.length; i += 4) {
    if (diff.data[i] !== 255 || diff.data[i + 1] || diff.data[i + 2]) continue
    const n = i / 4, key = `${Math.floor((n % width) / TILE) * TILE},${Math.floor(n / width / TILE) * TILE}`
    squares.set(key, (squares.get(key) ?? 0) + 1)
  }
  const [where, most] = [...squares].sort((x, y) => y[1] - x[1])[0] ?? ['', 0]
  const square = most / (TILE * TILE)
  return { share, square, where, diff, same: share <= 0.005 && square <= 0.3 }
}
