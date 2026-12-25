import { PNG } from 'pngjs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { difference } from '../../scripts/verify/pictures'

const W = 1440, H = 2600, w = 285, h = 356

/** A photograph the way the pages show one in a list: soft tones with a fine bright line. */
const photo = (hue: number) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><radialGradient id="g" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="hsl(${hue},25%,78%)"/><stop offset="1" stop-color="hsl(${hue},30%,16%)"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w / 2}" cy="${h * 0.42}" r="${w * 0.2}" fill="none" stroke="#f4f1e8" stroke-width="3.1"/><path d="M${w * 0.4} ${h * 0.56} L${w / 2} ${h * 0.7} L${w * 0.6} ${h * 0.56} Z" fill="#fff" opacity="0.9"/></svg>`)).png().toBuffer()

/** A list page with twelve photographs. `treat` changes one before it is put in its place. */
async function page(treat: (picture: Buffer, n: number) => Promise<Buffer> = async (p) => p) {
  const places = Array.from({ length: 12 }, (_, n) => ({ left: 434 + (n % 3) * 318, top: 60 + Math.floor(n / 3) * 620 }))
  const pictures = await Promise.all(places.map(async (at, n) => ({ ...at, input: await treat(await photo(30 + n), n) })))
  return PNG.sync.read(await sharp({ create: { width: W, height: H, channels: 3, background: '#b4c1c7' } }).composite(pictures).png().toBuffer())
}
/** What stands in for a photograph until it has come: ten points wide, drawn large. */
const standIn = async (p: Buffer) => sharp(await sharp(p).resize(10).toBuffer()).resize(w, h).blur(8).png().toBuffer()

describe('pictures of a page beside those kept from before', () => {
  it('are the same when nothing changed, also after a loss nobody can see', async () => {
    const before = await page()
    expect(difference(before, before)).toMatchObject({ share: 0, square: 0, same: true })
    expect(difference(before, await page(async (p) => sharp(await sharp(p).jpeg({ quality: 82 }).toBuffer()).png().toBuffer())).same).toBe(true)
  })

  it('are not the same when the photographs have stayed blurred, all of them or one', async () => {
    const before = await page()
    expect(difference(before, await page(standIn)).same).toBe(false)
    expect(difference(before, await page(async (p, n) => (n === 7 ? standIn(p) : p))).same).toBe(false)
  })

  it('are not the same when one photograph is missing, and the place is named', async () => {
    const d = difference(await page(), await page(async (p, n) => (n === 4 ? sharp({ create: { width: w, height: h, channels: 3, background: '#b4c1c7' } }).png().toBuffer() : p)))
    expect(d.same).toBe(false)
    const [x, y] = d.where.split(',').map(Number)
    expect(x).toBeGreaterThanOrEqual(720)
    expect(x).toBeLessThan(434 + 318 + w)
    expect(y).toBeGreaterThanOrEqual(640)
    expect(y).toBeLessThan(680 + h)
  })
})
