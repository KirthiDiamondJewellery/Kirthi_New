import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { createLocalReq } from 'payload'
import { asMedia } from '@/components/Media'
import { cms, settings } from '@/lib/cms'
import { storedFile } from '@/lib/storage'

const size = { width: 1200, height: 630 }
export const revalidate = 300

/**
 * The photograph the owner chose, cut to the card around the middle that staff have set. It is read here and handed over
 * as a JPEG: every photograph of the library is a WebP, and the drawing library leaves those out without a word.
 */
async function ground(chosen: unknown) {
  const photo = asMedia(chosen), payload = await cms()
  if (!photo?.filename || !photo.width || !photo.height) return null
  try {
    const file = await storedFile(await createLocalReq({}, payload), 'media', photo.filename)
    const grow = Math.max(size.width / photo.width, size.height / photo.height), width = Math.ceil(photo.width * grow), height = Math.ceil(photo.height * grow)
    const at = { left: Math.round(((width - size.width) * (photo.focalX ?? 50)) / 100), top: Math.round(((height - size.height) * (photo.focalY ?? 50)) / 100) }
    return await payload.config.sharp!(file).resize(width, height, { fit: 'fill' }).extract({ ...at, ...size }).jpeg({ quality: 90 }).toBuffer()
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
  const [s, font, logo] = await Promise.all([
    settings(),
    readFile(path.join(process.cwd(), 'src/fonts/newsreader-latin-400-normal.woff')),
    readFile(path.join(process.cwd(), 'public/logo.png')),
  ])
  const photo = await ground(s.defaultImage)
  const card = new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#18222a', color: '#edf1f2', fontFamily: 'Newsreader' }}>
        {photo ? <img src={`data:image/jpeg;base64,${photo.toString('base64')}`} alt="" {...size} style={{ position: 'absolute', inset: 0, opacity: 0.45 }} /> : null}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, width: '100%' }}>
          <img src={`data:image/png;base64,${logo.toString('base64')}`} alt="" width={143} height={180} />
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
