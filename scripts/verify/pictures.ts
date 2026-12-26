import type { Page } from '@playwright/test'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

/** Side of the squares a picture is compared in. A page is tall: one missing photograph is lost in a share of the whole, not in its own square. */
const TILE = 40

/**
 * The whole page as it is read. The bar at the foot of a phone's screen would lie over whatever happens to be there, a price
 * for example. And over a film the browser draws its own controls, with a ring that turns while the film is not loaded: it
 * stands at another place in every picture.
 */
export const whole = (page: Page) => page.screenshot({ fullPage: true, animations: 'disabled', style: '@media (max-width: 899px) { .dock { visibility: hidden !important } } video::-webkit-media-controls { display: none !important }' })

/**
 * Both pictures made smaller, each square of points becoming one: by how much one of its three colours differs where it
 * differs most (0 to 255). The edges of letters no longer count here, and what is missing, or has another colour, does.
 */
function smaller(a: PNG, b: PNG, side: number) {
  const { width, height } = a
  let most = 0, where = ''
  for (let top = 0; top < height; top += side) for (let left = 0; left < width; left += side) {
    const sum = [0, 0, 0], bottom = Math.min(top + side, height), right = Math.min(left + side, width)
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) for (let c = 0, i = (y * width + x) * 4; c < 3; c++) sum[c] += a.data[i + c] - b.data[i + c]
    const by = Math.max(...sum.map(Math.abs)) / ((bottom - top) * (right - left))
    if (by > most) { most = by; where = `${left},${top}` }
  }
  return { most, where }
}

/**
 * How far two pictures of the same size are apart, and in words why they are not the same.
 *
 * Point by point: the sensitivity is the one that notices a photograph that has stayed blurred. At half of it a whole page
 * of them passed as unchanged. And made smaller, because point by point a price that is gone is a few hundred points of a
 * page, and a page on another ground differs nowhere enough to count. The limits stand between what must be noticed (three
 * digits of a price are gone: 108 at an eighth, the words beside it: 51; another ground: from 14 at a fortieth) and letters
 * that lie one point beside where they were (25 and 4). tests/unit/pictures.spec.ts holds them there.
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
  const [at, most] = [...squares].sort((x, y) => y[1] - x[1])[0] ?? ['', 0]
  const square = most / (TILE * TILE), eighth = smaller(a, b, 8), fortieth = smaller(a, b, 40)
  const why = share > 0.005 || square > 0.3 ? `${(share * 100).toFixed(2)}% of the picture differs, most of all near ${at}, where ${Math.round(square * 100)}% of a square does`
    : eighth.most > 30 ? `something small is missing, new or of another colour near ${eighth.where}`
      : fortieth.most > 10 ? `the ground has another colour, most of all near ${fortieth.where}` : null
  return { share, square, eighth: eighth.most, fortieth: fortieth.most, where: share > 0.005 || square > 0.3 ? at : eighth.most > 30 ? eighth.where : fortieth.where, diff, why, same: why === null }
}
