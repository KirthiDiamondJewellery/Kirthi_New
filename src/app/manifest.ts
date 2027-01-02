import type { MetadataRoute } from 'next'
import { settings } from '@/lib/cms'

export const revalidate = 300

/** Lets phones show the house's icon and colours when the site is saved to the home screen, and its short name beneath the icon. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { name, shortName } = await settings()
  return {
    name, short_name: shortName?.trim() || name, start_url: '/', display: 'browser', background_color: '#18222a', theme_color: '#18222a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
