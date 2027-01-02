import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import { existsSync, readFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  // One day at first, a month after a quiet week, then a year. Every visitor's browser holds on to this, so it cannot be taken back
  // quickly: subdomains and preload are added only when every subdomain, mail included, is known to answer over https.
  { key: 'Strict-Transport-Security', value: 'max-age=86400' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
]
// Public pages load nothing from outside the site: photographs and film come from storage by way of the site's own addresses.
// Three places may stand in a frame, and only after a visitor has tapped on it (src/components/Elsewhere.tsx).
const csp = ["default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob:", "font-src 'self'",
  "connect-src 'self'", "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com/maps/", "frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; ')
// The editor in the admin needs more, so its policy closes only what it never uses.
const adminCsp = ["frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; ')

// Left by scripts/deploy-database.ts for the page that is shown when the database is gone.
const numbers = path.join(dirname, '.house-numbers.json')

const nextConfig: NextConfig = {
  // The file store is asked three times within a few seconds. Left alone, its package goes on for half an hour, while somebody waits.
  env: { HOUSE_NUMBERS: existsSync(numbers) ? readFileSync(numbers, 'utf8') : '[]', VERCEL_BLOB_RETRIES: '2' },
  poweredByHeader: false,
  // The proxy sends every spelling of an address to its one true form in a single step.
  skipTrailingSlashRedirect: true,
  // Every new picture costs the house a conversion, so only its own are made, and a question mark after the address makes no new one.
  // The widths are those of src/components/Media.tsx. The finer quality, 90, is for the close look at a photograph, where somebody enlarges a stone.
  images: { formats: ['image/avif', 'image/webp'], deviceSizes: [640, 828, 1200, 1440, 1920], qualities: [75, 90], localPatterns: [{ pathname: '/api/media/file/**', search: '' }, { pathname: '/logo.png', search: '' }], remotePatterns: [] },
  async headers() {
    return [
      { source: '/:path*', headers: security },
      { source: '/((?!admin|api).*)', headers: [{ key: 'Content-Security-Policy', value: csp }] },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Content-Security-Policy', value: adminCsp }] },
      // The API is closed to search, except the photographs and film it serves, which image search must be able to keep.
      // How long a file may be kept is not said here: a refusal has the same address (see fileDoor in src/lib/storage.ts).
      { source: '/api/((?!media/file/).*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      // What belongs to one buyer alone. robots.txt does not name these: a line there would only tell people where to look.
      ...['/buy/:path*', '/order/:path*', '/complaints/:number'].map((source) => ({ source, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] })),
    ]
  },
  webpack: (config) => {
    config.resolve.extensionAlias = { '.cjs': ['.cts', '.cjs'], '.js': ['.ts', '.tsx', '.js', '.jsx'], '.mjs': ['.mts', '.mjs'] }
    return config
  },
  turbopack: { root: path.resolve(dirname) },
}

const config = withPayload(nextConfig, { devBundleServerPackages: false })
// The CMS has every address ask the browser whether its screen is dark or light. Only the admin has a dark look. Anywhere else
// the question makes Chrome fetch the first page of a visit twice, and every photograph is kept once for each answer.
const headers = config.headers!
config.headers = async () => (await headers()).map((h) => (h.headers.some((x) => x.key === 'Critical-CH') ? { ...h, source: '/admin/:path*' } : h))

export default config
