import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import React from 'react'
import { Behaviours } from '@/components/Behaviours'
import { BackHome, Dock, Footer, Header, Menu, Sheet, Viewer } from '@/components/Chrome'
import { JsonLd } from '@/components/JsonLd'
import { PreviewBar } from '@/components/PreviewBar'
import { previewing, settings, siteInfo, SITE_URL } from '@/lib/cms'
import { OPEN } from '@/lib/meta'
import { organization, webSite } from '@/lib/structuredData'
import './styles.css'

const sans = localFont({ src: '../../fonts/bricolage-grotesque-latin-opsz-normal.woff2', variable: '--font-sans', weight: '200 800', display: 'swap' })
const mono = localFont({ src: [{ path: '../../fonts/dm-mono-latin-400-normal.woff2', weight: '400' }, { path: '../../fonts/dm-mono-latin-500-normal.woff2', weight: '500' }], variable: '--font-mono', display: 'swap', preload: false })

export const revalidate = 300
export const viewport: Viewport = { themeColor: '#1b262d', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export async function generateMetadata(): Promise<Metadata> {
  const s = await settings()
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: s.defaultTitle || s.name, template: `%s. ${s.name}` },
    verification: { google: s.googleVerification || undefined, other: s.bingVerification ? { 'msvalidate.01': s.bingVerification } : undefined },
    robots: OPEN,
    alternates: { types: { 'application/rss+xml': [{ url: '/journal/feed.xml', title: `The Journal. ${s.name}` }] } },
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [site, preview] = await Promise.all([siteInfo(), previewing()])
  return (
    <html lang="en-IN" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        {preview ? <PreviewBar serverURL={SITE_URL} /> : null}
        <Header />
        <main id="content">{children}<BackHome /></main>
        <Footer />
        <Dock />
        <Menu />
        <Sheet />
        <Viewer />
        <Behaviours />
        <JsonLd data={[organization(site), webSite(site)]} />
      </body>
    </html>
  )
}
