import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import React from 'react'
import { Behaviours } from '@/components/Behaviours'
import { BackHome, Dock, Footer, Header, Menu, OnTheWay, Sheet, Viewer } from '@/components/Chrome'
import { JsonLd } from '@/components/JsonLd'
import { Notice } from '@/components/Notice'
import { PreviewBar } from '@/components/PreviewBar'
import { journalTitle, previewing, settings, siteInfo, SITE_URL } from '@/lib/cms'
import { OPEN } from '@/lib/meta'
import { organization, webSite } from '@/lib/structuredData'
import { searchTitle } from '@/lib/searchTitle'
import './styles.css'

// Two families, self-hosted: a book serif for headings and a plain sans for everything else. The rupee sign was put into the
// serif from the family's own file of further letters (latin-ext), so that a price is set in one face. The sans has none.
// What stands in for them until they have come is adjusted in styles.css: Next.js would do it for Arial and Times alone, which no Android phone has.
const serif = localFont({ src: [{ path: '../../fonts/newsreader-latin-400-normal.woff2', weight: '400', style: 'normal' }, { path: '../../fonts/newsreader-latin-400-italic.woff2', weight: '400', style: 'italic' }], variable: '--font-serif', display: 'swap', fallback: ['StandInSerif', 'StandInSerifAndroid', 'Georgia', 'Times New Roman', 'serif'], adjustFontFallback: false })
const sans = localFont({ src: '../../fonts/instrument-sans-latin-wght-normal.woff2', variable: '--font-sans', weight: '400 700', display: 'swap', fallback: ['StandInSans', 'system-ui', 'Arial', 'sans-serif'], adjustFontFallback: false })

export const revalidate = 300
export const viewport: Viewport = { themeColor: '#18222a', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export async function generateMetadata(): Promise<Metadata> {
  const [s, journal] = await Promise.all([settings(), journalTitle()])
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: s.name, template: `%s. ${s.name}` },
    verification: { google: s.googleVerification || undefined, other: s.bingVerification ? { 'msvalidate.01': s.bingVerification } : undefined },
    robots: OPEN,
    // An iPhone makes a link to call out of every long number, and the number of a certificate is one. The boutiques' own numbers are links already.
    formatDetection: { telephone: false },
    alternates: { types: { 'application/rss+xml': [{ url: '/journal/feed.xml', title: searchTitle(journal, s) }] } },
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [site, preview] = await Promise.all([siteInfo(), previewing()])
  return (
    <html lang="en-IN" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        {preview ? <PreviewBar /> : null}
        <Notice />
        <Header />
        <main id="content">{children}<BackHome /></main>
        <Footer />
        <Dock />
        <Menu />
        <Sheet />
        <Viewer />
        <OnTheWay />
        <Behaviours />
        <JsonLd data={[organization(site), webSite(site)]} />
      </body>
    </html>
  )
}
