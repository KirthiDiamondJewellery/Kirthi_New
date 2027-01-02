'use client'

import { Broken } from '@/components/Broken'
import { BARE } from '@/lib/bareStyle'

/**
 * Shown when the frame of the page itself could not be made, which is what happens when the database is gone. Next draws it
 * without the site's styles and fonts, so it brings the few rules it needs.
 */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en-IN">
      <head><title>This page could not be shown</title><meta name="robots" content="noindex" /><meta name="viewport" content="width=device-width, initial-scale=1" /><style>{BARE}</style></head>
      <body><main><Broken retry={retry} /></main></body>
    </html>
  )
}
