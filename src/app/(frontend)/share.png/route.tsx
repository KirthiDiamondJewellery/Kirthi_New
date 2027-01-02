import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { createLocalReq } from 'payload'
import { asMedia } from '@/components/Media'
import { ratioOf } from '@/lib/photoLayout'
import { cms, settings } from '@/lib/cms'
import { storedFile } from '@/lib/storage'

const size = { width: 1200, height: 630 }
export const revalidate = 300

/** A picture of the library is read here and handed over as a kind the drawing library knows: every one is kept as a WebP, and it leaves those out without a word. */
const fileOf = async (name: string) => { const payload = await cms(); return payload.config.sharp!(await storedFile(await createLocalReq({}, payload), 'media', name)) }

/** The logo of the house on the card: 180 points high, and a wide one no wider than half the card. */
const HIGH = 180, WIDE = 600
async function emblem(chosen: unknown) {
  const logo = asMedia(chosen), ratio = ratioOf(logo), width = Math.round(Math.min(HIGH * ratio, WIDE))
  if (logo?.filename && logo.width && logo.height) {
    try { return { png: await (await fileOf(logo.filename)).resize({ width: width * 2 }).png().toBuffer(), width, height: Math.round(width / ratio) } } catch (e) { (await cms()).logger.error({ err: (e as Error).message }, 'The sharing picture was drawn with the built-in logo. It is drawn again within minutes.') }
  }
  return { png: await readFile(path.join(process.cwd(), 'public/logo.png')), width: 143, height: HIGH }
}

/**
 * The photograph the owner chose, cut to the card around the middle that staff have set.
 */
async function ground(chosen: unknown) {
  const photo = asMedia(chosen), payload = await cms()
  if (!photo?.filename || !photo.width || !photo.height) return null
  try {
    const grow = Math.max(size.width / photo.width, size.height / photo.height), width = Math.ceil(photo.width * grow), height = Math.ceil(photo.height * grow)
    const at = { left: Math.round(((width - size.width) * (photo.focalX ?? 50)) / 100), top: Math.round(((height - size.height) * (photo.focalY ?? 50)) / 100) }
    return await (await fileOf(photo.filename)).resize(width, height, { fit: 'fill' }).extract({ ...at, ...size }).jpeg({ quality: 90 }).toBuffer()
  } catch (e) {
    payload.logger.error({ err: (e as Error).message }, 'The sharing picture was drawn without its photograph. It is drawn again within minutes.')
    return null
  }
}

/**
 * The picture shown when a page without a photograph of its own is shared. It is composed here from the house's own material:
 * the logo and the name on the dark plate of the site, over the default sharing photograph once the owner has uploaded one.
 * The plate shows through enough for the name to be read over a white photograph too. Nothing in it is generated artwork.
 */
export async function GET() {
  const [s, font] = await Promise.all([settings(), readFile(path.join(process.cwd(), 'src/fonts/newsreader-latin-400-normal.woff'))])
  const [photo, logo] = await Promise.all([ground(s.defaultImage), emblem(s.logo)])
  const card = new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#18222a', color: '#edf1f2', fontFamily: 'Newsreader' }}>
        {photo ? <img src={`data:image/jpeg;base64,${photo.toString('base64')}`} alt="" {...size} style={{ position: 'absolute', inset: 0, opacity: 0.45 }} /> : null}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, width: '100%' }}>
          <img src={`data:image/png;base64,${logo.png.toString('base64')}`} alt="" width={logo.width} height={logo.height} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 84, letterSpacing: -1.5, lineHeight: 1 }}>{s.name}</div>
            <div style={{ marginTop: 20, width: 220, height: 2, background: '#c9a55f' }} />
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: 'Newsreader', data: font, weight: 400, style: 'normal' }] },
  )
  if (!photo) return card
  // With a photograph in it a PNG is heavier than WhatsApp takes. Whoever reads the address goes by the kind that is said here.
  const light = await (await cms()).config.sharp!(Buffer.from(await card.arrayBuffer())).jpeg({ quality: 82 }).toBuffer()
  return new Response(new Uint8Array(light), { headers: { 'Content-Type': 'image/jpeg' } })
}
