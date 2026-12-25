# Gate 0: discovery findings and decisions needed

> A record of December 2026. Where it differs from the code, the code is right. Decisions: `docs/decisions.md`. What is still open: `docs/decisions-needed.md`.

Phase 0 of the kirthidiamonds.com rebuild. Nothing has been built. This file records what the live site and old repo show, what the new site must do better, and what the owner needs to decide or supply before Phase 1 starts.

Evidence: a crawl of the live site at 390 px (42 real URLs), direct probes of 31 legacy and variant URLs, a menu audit at phone and desktop width, a throttled-phone load test of the home page, and a read of the old repo at commit `ac9bf33`. Raw data is in `pages.json`, `menu.json` and `raw/`.

The current site is used only to understand what is required. Its design, layouts and structure do not carry over.

## 1. Decisions already given in chat

- **The Boutique sells online, with Razorpay for payment.** Cart, checkout and orders are now in scope. Pieces still launch empty and the owner uploads them.
- **The current site is a source of requirements, not a template.**

## 2. Urgent, on the live site today (outside this rebuild)

Three security findings about the current deployment were reported to the owner in chat on 2026-12-02. The detail is held out of this file while the repository is public. Restore it here once the repository is private.

## 3. What is wrong with the live site (the reasons SEO and AEO are dropping)

### Menu and navigation

| Finding | Evidence |
|---|---|
| The menu button is a plain `div`, not a button. It has no name, cannot be reached by keyboard and is invisible to screen readers. | Element at the menu position: `DIV`, no enclosing control, no `aria-label`, no `tabindex`. |
| The open menu is not a dialog, does not lock page scroll, and on desktop does not close with Escape. | `menu.json` |
| Menu labels do not match page names. | "Savoir-Faire" opens Our Methodology. "Our Patrons" opens Kirthi Brides. "The Shop" opens The Boutique. "Kirthi Diamonds" means Home. The menu is titled "Manifesto". |
| Eight items only. Bespoke, Questions, Find a store, the policies and both topic pages are not in the phone menu. Kochi and Calicut appear only in the desktop menu. | `menu.json` |
| The open and close controls are in opposite corners (open top left, close top right). | Screenshots |
| The header "Boutique" link on desktop could not be clicked by the test browser within 5 seconds. | Needs a human check. Not confirmed as broken. |
| Breadcrumbs on four pages link to `/pages`, which returns 410 Gone. | `/pages/certified-diamonds`, `/pages/diamond-jewellery`, `/pages/exchange-policy`, `/pages/policies` |

### Broken pages and wrong responses

| Finding | Evidence |
|---|---|
| `/terms` shows the Boutique product grid, not the terms. | Rendered title "The Boutique", product list in the body. |
| `/faq` is in the sitemap but redirects to `/methodology`. | 301 |
| Missing pages return 410 Gone, not 404. Search engines read 410 as "removed on purpose". | `/blog`, `/store`, `/order-status`, any mistyped URL |
| The site's own security policy blocks its own features on every page: Google Ads tag, Cloudflare analytics, the Google Maps embed on both boutique pages, and all product images. | 3 to 8 console errors on all 33 pages; `Framing 'https://maps.google.com/' violates...` |
| Product images do not load. They are four Unsplash stock photographs, blocked by that same policy. | 60 image references to `images.unsplash.com` |
| The home page film is a YouTube embed that shows "unavailable" behind the heading. | Desktop screenshot |
| Trailing-slash, query-string and category URLs all answer 200 as duplicates. | `/heritage/`, `/brides?gallery=…`, seven `/journal?category=…` |

### What search engines and AI answer engines receive

| Finding | Evidence |
|---|---|
| Without JavaScript a page carries 900 to 3,700 characters of text. The rest arrives only after a 2.3 MB content download. | `inventory.md`, second table |
| Ten rendered pages have no `h1`: all journal articles after rendering, `/shop` and `/terms`. | `inventory.md` |
| The home page `h1` in the HTML is "Purity in every facet"; the heading people see is "Our Diamond Heritage". | Crawl |
| Every page ships the same structured data: one Organization, three JewelryStore entries (there are two boutiques) and a WebSite. After JavaScript runs, a journal article carries 18 blocks, including five JewelryStore entries, a Product on an article, and one that is invalid JSON. | Crawl of the GIA and IGI article |
| No `BlogPosting`, no valid `Product`, no page-level `FAQPage` in the HTML that crawlers receive. | Crawl |
| Every page uses the same social image. The journal code contains an unfilled template value, `${canonicalBaseUrl}/journal-cover.jpg`. | Raw `og:image` values |
| Six URLs share the title "The Boutique", and `/find-a-store` shares its title with `/pages/diamond-jewellery`. | Duplicate titles |
| Product URLs are query strings whose canonical points to `/shop`, so no product can be indexed. | `/shop?product=…` |
| Journal articles are short: 190 to 500 words on the page, though the index labels them 5 to 7 minute reads. | Word counts in `inventory.md` |
| Cloudflare inserted hidden links to machine-written decoy pages (titles such as "Argumentation Theory" and "Photonics") into 36 pages during the crawl. This looks like Cloudflare's AI Labyrinth feature. `robots.txt` meanwhile invites GPTBot, ClaudeBot and PerplexityBot in. The two settings work against each other. | `pages-all.json` |

### Speed

Home page on a throttled phone profile (slow 4G, CPU slowed four times): largest content painted at **8.0 s** against a 2.5 s target. 60 requests, about 1.6 MB, of which about 1 MB is JavaScript against a 170 KB target. Layout shift was fine (0.003). One run, so treat it as indicative; Lighthouse runs properly once the verification engine exists.

### Facts that disagree with each other

| Fact | Versions found |
|---|---|
| Kochi PIN code | 682025 (content database) and 682024 (contact and topic pages) |
| Kochi boutique name | "Kochi Flagship Boutique", "Kochi Boutique", "Kirthi Diamonds Kochi" |
| Calicut name and city | "Calicut Showroom", "Calicut Boutique"; city written as both Calicut and Kozhikode |
| Hours | Same times in at least six formats ("10:00 AM – 7:00 PM", "10:00–19:00", "Monday to Saturday, 10:00–19:00" and others) |
| Phone | +91 98470 86990 (Kochi) and +91 98470 86002 (Calicut) are consistent. The site-wide contact and WhatsApp number is the Kochi one. Confirm that is intended. |
| Experience | "15+ years" on Maison and a topic page; "est. 2006" (20 years) and "since 1975" elsewhere |
| Policy name | "lifetime exchange policy", "lifetime buyback policy", "lifetime buyback and exchange policy", "lifetime exchange and buyback policy" |
| Stat on the home page | "Flawless Standard: Inter." (truncated placeholder) |

### Voice

No exact matches for "concierge", "private viewing" or "private appointment" were found in rendered pages, the journal content or the old source. The consultation form does say "Schedule a private consultation", which is the same register. Proposed: add "private consultation" to the banned list.

### Real media

The live site has almost no photography. Across all pages the crawl found the logo, one shared social image, four Unsplash stock photographs, map tiles, two YouTube films and a few images embedded as text in the content payload. The five products are invented pieces with stock photographs and prices of ₹28 to ₹45 lakh. None of this carries over. **The new site needs real professional photography and film before any page can show an image.**

## 4. Where the brief and the evidence disagree

| Brief says | Found |
|---|---|
| Both www and non-www answer 200 | www and http now 301 to `https://kirthidiamonds.com`. Trailing-slash duplicates remain. |
| No JSON-LD | JSON-LD exists but is the same on every page, lists three stores, and multiplies after JavaScript runs. |
| Journal index lists 16 articles, sitemap 10 | Index, sitemap and database all hold 10. The repo names 5 short-slug aliases and 1 retired article, which makes 16. See `url-redirect-map.md` section 4. |
| Journal copy contains banned vocabulary | Not found in the current journal content. |
| Content in a Cloud SQL instance that auto-pauses | The server reads Firestore first and falls back to Cloud SQL. |
| `/faq` is a page | It redirects to `/methodology` today. Built as a real page in the new site. |

## 5. Improvements proposed beyond fixing the above

1. **Navigation that names things plainly.** Menu items use the page names. One menu structure for phone and desktop: Boutique, Brides, Bespoke, The house (Heritage, Methodology, Maison), Journal, Visit (Kochi, Calicut, Find a store), Contact. Real button, real dialog, focus trapped, Escape closes, scroll locked.
2. **Every page ends in a next step.** Consultation request, enquire, WhatsApp, call, directions. On phones the primary action stays within thumb reach.
3. **Facts stored once.** Founding year, family-trade year, certification threshold, hallmark purities, policy name, addresses, phones and hours each live in one admin field and render everywhere from it, including structured data.
4. **One URL per thing.** Pieces, collections, bridal stories and articles each get a real path, a unique title, description, social image and the right structured data, all in the HTML.
5. **Journal worth quoting.** Each article leads with a 40 to 60 word direct answer, carries its own FAQs, sources and a named author with credentials. The ten existing articles are thin; the owner may want them expanded during migration, with every change shown for approval.
6. **Honest 404.** A designed page with search of the site's own sections and the consultation routes. 410 only for content deliberately retired.
7. **AI crawlers get the real pages.** Decide the policy once (recommended: allow) and make `robots.txt`, `llms.txt` and the Cloudflare settings agree.
8. **Boutique pages that help someone arrive.** Working map, directions links, parking, landmarks, holiday hours, real photographs of the premises.
9. **E-commerce built for one-of-a-kind pieces.** See section 6.

## 6. What "Razorpay e-commerce" adds to the build

The brief's piece model already holds price, availability and a per-piece "enquire or buy online" setting. Selling online adds:

- Cart, checkout, order confirmation and order-status pages; none indexed.
- Razorpay order creation and signature verification on the server, plus the payment webhook, so an order is marked paid only when Razorpay confirms it.
- Stock of one: a piece is reserved when checkout starts and released if payment is not completed, so two people cannot buy the same piece.
- Orders in the admin: status, payment reference, customer, delivery details, notes, refund record.
- Order emails to the customer and the boutique.
- Tax invoice with GST.
- Policies that match: delivery, returns, cancellation, refund. Razorpay requires these pages to be public.
- `Product` structured data with price and availability, generated only for pieces that have a price.
- Verification engine: a full checkout in Razorpay test mode on every run, including failed and abandoned payments.

## 7. Questions for the owner

### Selling

1. Deliver within India only, or abroad as well?
2. Is every piece buyable online, or do some stay "enquire" (for example above a price the owner chooses)?
3. Are prices shown with GST included?
4. Indian rules require the buyer's PAN for jewellery purchases above a set value. Please confirm the threshold and process with your accountant so checkout can collect what is needed.
5. Delivery method and insurance for high-value pieces, and who pays.
6. Returns, cancellation and refund terms for online orders.
7. Is there an existing Razorpay account with KYC complete? Test and live keys will be needed, entered through a secure form, never in chat.
8. Does the gold-rate display and the exchange calculator from the current site carry over? Neither is in the brief.

### Facts to confirm

9. "A bespoke diamond house est. 2006", family diamond trade since 1975.
10. Diamonds above 0.30 ct certified by GIA or IGI.
11. Gold BIS-hallmarked in 18kt and 22kt.
12. Kochi: 34/572, By Pass Road, Palarivattom. PIN 682025 or 682024?
13. Calicut: 61/11508A, Opposite Federal Bank, Puthiyara, Kozhikode 673004. Written as Calicut or Kozhikode?
14. Official boutique names.
15. Hours: Kochi Mon to Sat 10:00 to 19:00, Calicut Mon to Sat 09:30 to 19:30, both closed Sunday.
16. Phones: Kochi +91 98470 86990, Calicut +91 98470 86002. Which number is the WhatsApp number?
17. Email: info@kirthidiamonds.com. Separate addresses for each boutique or for orders?
18. The policy's correct name and terms: exchange, buyback, or both?
19. "15+ years": remove, or replace with a figure you stand behind?
20. Journal: are there six more articles beyond the ten found?
21. Journal author is shown as Shekar Menon. Credentials to display?
22. `/about` redirects to `/maison` today. Keep, or send to `/heritage`?

### Stack and hosting

23. Stack: Next.js (App Router), React 19, TypeScript, Payload CMS 3.x with Postgres. Current published versions checked on npm: Payload 3.94.2, which requires Node 22.23.5 or later in the 22 line (or 24.22.3 or later) and Next.js 15.2 to 15.4 or 16.4.5 and later. Confirm.
24. Hosting: A (Vercel, Mumbai) or B (Google Cloud, `asia-south1`).
25. **A new, empty GitHub repository** not connected to AI Studio. This session's files do not survive the session, so nothing can be kept until this exists. Please create it (private) and add it to the session.
26. AI crawlers: allow (recommended) or block? And may the Cloudflare decoy-link feature be switched off?
27. Add "private consultation" to the banned vocabulary?

### To supply

28. Logo files (vector), brand colours if any.
29. Search Console export of indexed URLs, for the legacy redirect map.
30. Real professional photographs and film: pieces, workshop, hands and tools, drawings, certificates, both boutiques inside and out, people. Until these arrive, pages show flat tonal blocks.
31. Confirm whether the two YouTube films (`cGrZrg3_BQw`, `GQiip82DaWg`) are real Kirthi footage, and supply the camera originals if so.
32. Bridal stories: names, consent documents, photographs and credits. The one entry on the live site ("Anjali & Karthik") has no image; confirm whether it is real.
33. New URL choices in `url-redirect-map.md` section 5.

## 8. Not done in Phase 0

- No Lighthouse run. One throttled load test only.
- Legacy Wix URLs beyond those in the old code are unknown until the Search Console export arrives.
- The write endpoints on the live site were read in code, not tested.
- The desktop "Boutique" header link result needs a human check.
- WebKit was not used; the crawl ran in Chromium.
