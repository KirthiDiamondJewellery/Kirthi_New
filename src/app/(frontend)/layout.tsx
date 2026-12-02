import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import Image from 'next/image'
import Link from 'next/link'
import React from 'react'
import { JsonLd } from '@/components/JsonLd'
import { PreviewBar } from '@/components/PreviewBar'
import { boutiques, isLive, navigation, previewing, settings, siteInfo, SITE_URL } from '@/lib/cms'
import { OPEN } from '@/lib/meta'
import { organization, webSite } from '@/lib/structuredData'
import './styles.css'

const sans = localFont({ src: '../../fonts/bricolage-grotesque-latin-opsz-normal.woff2', variable: '--sans', weight: '200 800', display: 'swap' })
const mono = localFont({ src: [{ path: '../../fonts/dm-mono-latin-400-normal.woff2', weight: '400' }, { path: '../../fonts/dm-mono-latin-500-normal.woff2', weight: '500' }], variable: '--mono', display: 'swap' })

export const revalidate = 300
export const viewport: Viewport = { themeColor: '#1b262d', width: 'device-width', initialScale: 1 }

export async function generateMetadata(): Promise<Metadata> {
  const s = await settings()
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: s.defaultTitle || s.name, template: `%s. ${s.name}` },
    verification: { google: s.googleVerification || undefined, other: s.bingVerification ? { 'msvalidate.01': s.bingVerification } : undefined },
    // Let search engines show full snippets and large image and film previews.
    robots: OPEN,
    alternates: { types: { 'application/rss+xml': [{ url: '/journal/feed.xml', title: `The Journal. ${s.name}` }] } },
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [s, nav, shops, site, preview] = await Promise.all([settings(), navigation(), boutiques(), siteInfo(), previewing()])
  const menu = (await Promise.all((nav.menu ?? []).map(async (m) => ((await isLive(m.link)) ? m : null)))).filter((m) => m !== null)
  const footer = (await Promise.all((nav.footer ?? []).map(async (m) => ((await isLive(m.link)) ? m : null)))).filter((m) => m !== null)
  return (
    <html lang="en-IN" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        {preview ? <PreviewBar serverURL={SITE_URL} /> : null}
        <header className="top">
          <Link className="wordmark" href="/"><Image src="/logo.png" alt="" width={507} height={640} priority />{s.name}</Link>
          <details className="menu">
            <summary>Menu</summary>
            <nav aria-label="Main">
              <ol>
                <li><Link href="/">{nav.homeLabel || 'Home'}</Link></li>
                {menu.map((m) => (<li key={m.link}><Link href={m.link}>{m.label}</Link>{m.description ? <span>{m.description}</span> : null}</li>))}
                <li><Link href="/contact">{nav.primaryActionLabel || 'Request a consultation'}</Link></li>
              </ol>
            </nav>
          </details>
          <Link className="btn primary top-action" href="/contact">{nav.primaryActionLabel || 'Request a consultation'}</Link>
        </header>
        <main id="content">{children}</main>
        <footer className="foot">
          {shops.length > 0 && (
            <div className="places">
              {shops.map((b) => (
                <address key={b.id}>
                  <strong>{b.name}</strong>
                  <span>{b.streetAddress}, {b.locality}{b.postalCode ? ` ${b.postalCode}` : ''}</span>
                  <a href={`tel:${b.phone.replace(/\s/g, '')}`}>{b.phone}</a>
                </address>
              ))}
            </div>
          )}
          {footer.length > 0 && <nav aria-label="Footer"><ul>{footer.map((m) => <li key={m.link}><Link href={m.link}>{m.label}</Link></li>)}</ul></nav>}
          <p className="mono">{s.name}</p>
        </footer>
        <JsonLd data={[organization(site), webSite(site)]} />
      </body>
    </html>
  )
}
