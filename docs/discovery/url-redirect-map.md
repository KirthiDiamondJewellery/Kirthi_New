# URL and redirect map (proposal for Gate 0)

> A record of December 2026. Where it differs from the code, the code is right. Decisions: `docs/decisions.md`. What is still open: `docs/decisions-needed.md`.

Rule: every URL that exists today keeps working, either at the same path or through one 301 straight to its replacement. Canonical host is `https://kirthidiamonds.com` (no www, no trailing slash).

Sources: the five live sitemaps, a full link crawl, the redirect rules in the old repo's `server.ts`, and direct probes of the live site. Legacy Wix URLs beyond those listed here need the Search Console export requested at Gate 0.

## 1. Pages that keep their path

| Path | New page | Today |
|---|---|---|
| `/` | Home | 200 |
| `/shop` | The Boutique | 200 |
| `/brides` | Kirthi Brides | 200 |
| `/bespoke` | Bespoke | 200 |
| `/heritage` | The Heritage | 200 |
| `/methodology` | Our Methodology | 200 |
| `/maison` | The Maison | 200 |
| `/journal` | The Journal | 200 |
| `/journal/[slug]` x 10 | Journal articles (list in section 4) | 200 |
| `/kochi` | Kochi boutique | 200 |
| `/calicut` | Calicut boutique | 200 |
| `/find-a-store` | Find a store | 200 |
| `/contact` | Contact and consultation | 200 |
| `/terms` | Terms | 200, but shows the Boutique instead of terms |
| `/pages/policies` | Policies | 200 |
| `/pages/exchange-policy` | Exchange policy | 200 |
| `/pages/diamond-jewellery` | Topic page | 200 |
| `/pages/certified-diamonds` | Topic page | 200 |

## 2. Paths that change behaviour

| Path today | Today | New behaviour | Why |
|---|---|---|---|
| `/faq` | 301 to `/methodology`, yet listed in the sitemap | 200, a real Questions page | The brief requires `/faq`. The current redirect sends a sitemap URL elsewhere. |
| `/shop?product=aurora-borealis` and four more | 200, canonical points to `/shop` | 301 to `/shop` | The five products are placeholders and are not carried over. |
| `/brides?gallery=anjali-k` | 200, duplicate of `/brides` | 301 to `/brides` until a real bridal story exists at its own URL | Query-string duplicates. |
| `/journal?category=…` (7 values) | 200, duplicates of `/journal` | Canonical to `/journal`; filter kept as a non-indexed view, or real category pages if the owner wants them | Seven duplicate URLs today. |
| `/pages` | 410 | 301 to `/` | Linked from the site's own breadcrumbs. |
| any trailing-slash variant, e.g. `/heritage/` | 200 duplicate | 301 to the path without the slash | One URL per page. |
| mixed-case paths, e.g. `/Heritage` | 410 | 301 to lowercase | Typed and shared links. |
| unknown paths | 410 Gone | 404 with a designed page | 410 tells search engines the page was removed on purpose. It is right only for content deliberately retired. |
| `/admin` | 200, public | Login page, `noindex`, excluded from sitemap and disallowed in robots | The admin shell is reachable by anyone today. |

## 3. Legacy redirects to carry over (all single hop)

| From | To |
|---|---|
| `www.` and `http://` variants of every path | same path on `https://kirthidiamonds.com` |
| `/about` | `/maison` (the old code has two rules, `/maison` and `/heritage`; the live site answers `/maison`. Owner to confirm.) |
| `/collections`, `/collections/*` | `/shop` |
| `/category/*`, `/category/all-products` | `/shop` |
| `/product-page/*` | `/shop` |
| `/projects/*`, `/portfolio` | `/heritage` |
| `/post/*` | `/journal` |
| `/terms-conditions`, `/privacy-policy`, `/cancellation-returns`, `/shipping-policy` | `/terms` today. Proposed: `/pages/policies` for the last three once that page carries those sections. Owner to confirm. |
| `/shop/contact-us` | `/contact` |
| `/pages/diamond-jewellery-in-kochi-kirthi-diamonds-palarivattom-boutique` | `/kochi` |
| `/journal/investment-grade-diamond-jewellery-guide` | `/journal/investment-grade-diamond-jewellery-a-complete-buyer-s-guide-for-india` |
| `/journal/diamond-jewellery-vs-gold-investment-kerala` | `/journal/diamond-jewellery-vs-gold-as-an-investment-in-kerala-what-you-need-to-know` |
| `/journal/gia-vs-igi-certified-diamonds-india-guide` | `/journal/gia-vs-igi-certified-diamonds-which-should-you-choose-when-buying-in-india` |
| `/journal/antique-diamond-jewellery-kerala-traditional-weddings` | `/journal/antique-diamond-jewellery-designs-for-traditional-kerala-weddings` |
| `/journal/artisanal-vs-mass-produced-diamond-jewellery` | `/journal/artisanal-diamond-jewellery-vs-mass-produced-what-is-the-real-difference` |
| `/journal/onam-2026-diamond-jewellery-guide-what-to-buy-and-where-in-kerala` | `/journal` (article was retired) |
| `/sitemap-index.xml`, `/sitemap-journal.xml`, `/sitemap-boutique.xml`, `/sitemap-pages.xml` | `/sitemap.xml` |

## 4. Journal: 10 articles found, not 16

The live journal index, the journal sitemap and the content database all hold the same ten articles:

1. `2026-jewellery-trends-report-from-global-style-shifts-to-kerala-bridal-choices`
2. `antique-diamond-jewellery-designs-for-traditional-kerala-weddings`
3. `artisanal-diamond-jewellery-vs-mass-produced-what-is-the-real-difference`
4. `diamond-jewellery-vs-gold-as-an-investment-in-kerala-what-you-need-to-know`
5. `diamonds-engagement-a-comprehensive-guide-to-choosing-the-perfect-ring`
6. `gia-vs-igi-certified-diamonds-which-should-you-choose-when-buying-in-india`
7. `how-to-identify-quality-in-diamond-jewellery-brands`
8. `investment-grade-diamond-jewellery-a-complete-buyer-s-guide-for-india`
9. `the-art-of-hand-hammering-and-manual-stone-setting-how-kirthi-diamonds-crafts-jewellery-built-to-last-generations`
10. `the-art-of-jewellery-design-finding-inspiration`

The old repo also names five short-slug aliases and one retired article (Onam 2026). Ten plus five plus one is sixteen, which may be where the brief's figure comes from. If six more real articles exist somewhere, the owner needs to say where.

## 5. New URLs to decide at Gate 0

| Content | Proposed | Alternative |
|---|---|---|
| Collections | `/shop/collections/[slug]` | `/collections/[slug]` (would need the legacy `/collections/*` redirect narrowed) |
| Bridal stories | `/brides/[slug]` | stories shown only on `/brides` |
| Bespoke case studies | `/bespoke/[slug]` | shown only on `/bespoke` |
| Cart, checkout, order status | `/cart`, `/checkout`, `/orders/[id]`, all `noindex` | n/a |
