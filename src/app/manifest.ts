import type { MetadataRoute } from 'next'

/** Lets phones show the house's icon and colours when the site is saved to the home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kirthi Diamond Jewellery', short_name: 'Kirthi', start_url: '/', display: 'browser', background_color: '#1a242b', theme_color: '#1a242b',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
