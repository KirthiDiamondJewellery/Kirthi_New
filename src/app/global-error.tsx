'use client'

import { Broken } from '@/components/Broken'

/**
 * Shown when the frame of the page itself could not be made, which is what happens when the database is gone. Next draws it
 * without the site's styles and fonts, so it brings the few rules it needs.
 */
const style = `
body{margin:0;min-height:100dvh;display:grid;place-content:center;background:#f4eddd;color:#1e150d;font:400 1rem/1.6 system-ui,Arial,sans-serif}
.wrap{max-width:34rem;padding:2rem 1.25rem}
h1{margin:0 0 .75rem;font:400 2rem/1.15 Georgia,'Times New Roman',serif}
p{margin:0 0 1.25rem}
.actions{display:flex;flex-wrap:wrap;gap:.75rem}
.btn{display:inline-flex;align-items:center;min-height:44px;box-sizing:border-box;padding:.6rem 1.1rem;border:1px solid #8a6a2c;background:none;color:inherit;font:inherit;text-decoration:none;cursor:pointer}
.btn.primary{background:#1e150d;border-color:#1e150d;color:#f4eddd}
.btn:focus-visible{outline:2px solid #1e150d;outline-offset:3px}
`
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en-IN">
      <head><title>This page could not be shown</title><meta name="robots" content="noindex" /><meta name="viewport" content="width=device-width, initial-scale=1" /><style>{style}</style></head>
      <body><main><Broken retry={retry} /></main></body>
    </html>
  )
}
