/**
 * Addresses of the present site, and of the one before it, that will not be pages any more, and where each one leads.
 * Made from docs/discovery/url-redirect-map.md. They are put under Redirects in the admin by "pnpm load:addresses",
 * where they can be changed like any other. Addresses that search engines still know come from the Search Console export.
 */
export const OLD_ADDRESSES: [from: string, to: string][] = [
  ['/about', '/maison'],
  ['/collections/*', '/shop'],
  ['/category/*', '/shop'],
  ['/product-page/*', '/shop'],
  ['/shop/contact-us', '/contact'],
  ['/projects/*', '/heritage'],
  ['/portfolio', '/heritage'],
  ['/post/*', '/journal'],
  ['/terms-conditions', '/terms'],
  ['/privacy-policy', '/pages/policies'],
  ['/cancellation-returns', '/pages/policies'],
  ['/shipping-policy', '/pages/policies'],
  ['/pages', '/'],
  ['/pages/diamond-jewellery-in-kochi-kirthi-diamonds-palarivattom-boutique', '/kochi'],
  ['/journal/investment-grade-diamond-jewellery-guide', '/journal/investment-grade-diamond-jewellery-a-complete-buyer-s-guide-for-india'],
  ['/journal/diamond-jewellery-vs-gold-investment-kerala', '/journal/diamond-jewellery-vs-gold-as-an-investment-in-kerala-what-you-need-to-know'],
  ['/journal/gia-vs-igi-certified-diamonds-india-guide', '/journal/gia-vs-igi-certified-diamonds-which-should-you-choose-when-buying-in-india'],
  ['/journal/antique-diamond-jewellery-kerala-traditional-weddings', '/journal/antique-diamond-jewellery-designs-for-traditional-kerala-weddings'],
  ['/journal/artisanal-vs-mass-produced-diamond-jewellery', '/journal/artisanal-diamond-jewellery-vs-mass-produced-what-is-the-real-difference'],
  ['/journal/onam-2026-diamond-jewellery-guide-what-to-buy-and-where-in-kerala', '/journal'],
  ['/sitemap-index.xml', '/sitemap.xml'],
  ['/sitemap-journal.xml', '/sitemap.xml'],
  ['/sitemap-boutique.xml', '/sitemap.xml'],
  ['/sitemap-pages.xml', '/sitemap.xml'],
]

/** Addresses of the present site that stay pages. On the day of the change every one of them must open. */
export const KEPT_ADDRESSES = [
  '/', '/shop', '/brides', '/bespoke', '/heritage', '/methodology', '/maison', '/journal', '/kochi', '/calicut', '/find-a-store', '/contact', '/faq', '/terms',
  '/pages/policies', '/pages/exchange-policy', '/pages/diamond-jewellery', '/pages/certified-diamonds',
  '/journal/2026-jewellery-trends-report-from-global-style-shifts-to-kerala-bridal-choices',
  '/journal/antique-diamond-jewellery-designs-for-traditional-kerala-weddings',
  '/journal/artisanal-diamond-jewellery-vs-mass-produced-what-is-the-real-difference',
  '/journal/diamond-jewellery-vs-gold-as-an-investment-in-kerala-what-you-need-to-know',
  '/journal/diamonds-engagement-a-comprehensive-guide-to-choosing-the-perfect-ring',
  '/journal/gia-vs-igi-certified-diamonds-which-should-you-choose-when-buying-in-india',
  '/journal/how-to-identify-quality-in-diamond-jewellery-brands',
  '/journal/investment-grade-diamond-jewellery-a-complete-buyer-s-guide-for-india',
  '/journal/the-art-of-hand-hammering-and-manual-stone-setting-how-kirthi-diamonds-crafts-jewellery-built-to-last-generations',
  '/journal/the-art-of-jewellery-design-finding-inspiration',
]
