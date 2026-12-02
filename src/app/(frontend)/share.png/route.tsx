import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { settings } from '@/lib/cms'

const size = { width: 1200, height: 630 }
export const revalidate = 300

/**
 * The picture shown when a page is shared. It is composed here from the house's own material:
 * the logo and the name, over the default sharing photograph once the owner has uploaded one.
 * Nothing in it is generated artwork.
 */
export async function GET() {
  const [s, font, logo] = await Promise.all([
    settings(),
    readFile(path.join(process.cwd(), 'src/fonts/bricolage-grotesque-latin-500-normal.woff')),
    readFile(path.join(process.cwd(), 'public/logo.png')),
  ])
  const photo = typeof s.defaultImage === 'object' && s.defaultImage?.url ? s.defaultImage.url : null
  const base = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: 'radial-gradient(circle at 50% 40%, #2f414c, #1b262d 60%, #131b20)', color: '#deeef3', fontFamily: 'Bricolage' }}>
        {photo ? <img src={photo.startsWith('http') ? photo : base + photo} alt="" width={1200} height={630} style={{ position: 'absolute', inset: 0, objectFit: 'cover', opacity: 0.55 }} /> : null}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, width: '100%' }}>
          <img src={`data:image/png;base64,${logo.toString('base64')}`} alt="" width={143} height={180} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 76, letterSpacing: -3, lineHeight: 1 }}>{s.name}</div>
            <div style={{ marginTop: 20, width: 220, height: 5, background: 'linear-gradient(90deg, #97672c, #e6b863, #bf934c)' }} />
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: 'Bricolage', data: font, weight: 500, style: 'normal' }] },
  )
}
