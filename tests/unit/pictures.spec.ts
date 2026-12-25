import fs from 'node:fs'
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

describe('the page of a piece beside the picture kept of it', () => {
  // A part of the kept picture itself: the name, the price with its notes, and the ground around them.
  const kept = sharp(fs.readFileSync('tests/visual/piece-full-1440.png')).extract({ left: 720, top: 80, width: 720, height: 640 }).removeAlpha().png().toBuffer()
  const ground = kept.then(async (b) => { const { data } = await sharp(b).extract({ left: 700, top: 600, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true }); return [...data] })
  const against = async (changed: Buffer) => difference(PNG.sync.read(await kept), PNG.sync.read(await sharp(changed).png().toBuffer()))
  /** The ground laid over a place, as if what stood there were gone. */
  const without = async (left: number, top: number, width: number, height: number) => { const [r, g, b] = await ground; return sharp(await kept).composite([{ input: { create: { width, height, channels: 3, background: { r, g, b } } }, left: left - 720, top: top - 80 }]).png().toBuffer() }
  /** The ground, and nothing else, in another colour. */
  const on = async (to: number[]) => { const from = await ground, { data, info } = await sharp(await kept).raw().toBuffer({ resolveWithObject: true }); for (let i = 0; i < data.length; i += 3) if (from.every((c, k) => Math.abs(data[i + k] - c) <= 6)) for (let k = 0; k < 3; k++) data[i + k] = to[k]; return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer() }

  it('is not the same without the price, or with three digits of it gone, and says where', async () => {
    for (const [left, width] of [[1034, 138], [1121, 51]]) {
      const d = await against(await without(left, 312, width, 40)), [x, y] = d.where.split(',').map(Number)
      expect(d.same).toBe(false)
      expect(d.why).toMatch(/missing, new or of another colour near/)
      expect([x + 720 >= left - 8, x + 720 <= left + width, y + 80 >= 304, y + 80 <= 352]).toEqual([true, true, true, true])
    }
  })

  it('is not the same without the words on tax and on PAN beneath the price', async () => {
    for (const [left, top, width, height] of [[1174, 320, 110, 30], [1034, 360, 300, 48]]) expect((await against(await without(left, top, width, height))).same).toBe(false)
  })

  it.each([['beige', [200, 192, 178]], ['pink', [205, 190, 198]], ['green', [181, 205, 185]], ['much lighter', [214, 224, 229]]])('is not the same on a %s ground', async (_, to) => {
    expect((await against(await on(to))).same).toBe(false)
  })

  it.each([['aside', 1, 0], ['down', 0, 1]])('has the same colours made smaller when all of it has moved one point %s: letters that lie a little otherwise are no fault', async (_, x, y) => {
    const [r, g, b] = await ground, part = await sharp(await kept).extract({ left: 0, top: 0, width: 720 - x, height: 640 - y }).toBuffer()
    const d = await against(await sharp({ create: { width: 720, height: 640, channels: 3, background: { r, g, b } } }).composite([{ input: part, left: x, top: y }]).png().toBuffer())
    expect([d.eighth <= 30, d.fortieth <= 10], `${d.eighth}, ${d.fortieth}`).toEqual([true, true])
  })
})
