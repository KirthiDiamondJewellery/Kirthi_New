# Decisions log

Decisions of the owner, and what was found or recommended on the way, in the order of time. The last column says which it is. What is still open stands in `docs/decisions-needed.md`.

| Date | Decision | Source |
|---|---|---|
| 2026-12-02 | The current site is used only to understand requirements. Nothing is copied from it. | Owner, chat |
| 2026-12-02 | The Boutique is e-commerce, with Razorpay for payment. | Owner, chat |
| 2026-12-02 | Hosting: Vercel (option A, Mumbai region). | Owner, chat |
| 2026-12-02 | Stack: Next.js App Router, React 19, TypeScript strict, Payload CMS 3.x, Postgres. | Owner, chat |
| 2026-12-02 | New site lives in `KirthiDiamondJewellery/Kirthi_New`. | Owner, chat |
| 2026-12-02 | Gate 1: direction B, "The atelier", is chosen. (Redrawn the same day, see "The redrawn version is chosen".) | Owner, chat |
| 2026-12-02 | Stand-in photographs may be used as reference to get the look right. They stay in prototypes and never ship. | Owner, chat |
| 2026-12-02 | The preview is redone from the logo: its ribbon, facets and colours. One piece of jewellery is the navigation; each part transforms the same image and opens its page. | Owner, chat |
| 2026-12-02 | No stage or panel behind the piece. Colours come from the logo. The gold swirl, drawn as a fine line, is the transition between states and pages. | Owner, chat |
| 2026-12-02 | Buttons and controls are curved, not sharp. | Owner, chat |
| 2026-12-02 | A button to call the Calicut boutique sits beside the one for Kochi. | Owner, chat |
| 2026-12-02 | The row of page chips under the necklace is removed; the parts of the piece are the navigation on the home screen. | Owner, chat |
| 2026-12-02 | A Custom Jewellery section is added as a seventh part of the house (it is the page the brief lists at `/bespoke`, shown to visitors as "Custom Jewellery"). Lead times and pricing basis on it come from the current site. (Both confirmed the same day, with new lead times.) | Owner, chat |
| 2026-12-02 | The home headline should speak of drawing, concept or imagination, in a more whimsical voice. "From drawing to diamond" is rejected: the house makes jewellery. (Settled the same day: "Celebrated craftsmanship.") | Owner, chat |
| 2026-12-02 | Lead times: solitaires 2 weeks; bridal sets 2 to 4 weeks once the design is finalised. These replace the figures on the current site. | Owner, chat |
| 2026-12-02 | As many details as possible, including those on Custom Jewellery, are editable from the admin. See `docs/discovery/content-model.md`, additions 5 and 6. | Owner, chat |
| 2026-12-02 | Pricing basis confirmed: the certified diamonds and the weight of gold, plus making charges. | Owner, chat |
| 2026-12-02 | Home headline: "Celebrated craftsmanship." | Owner, chat |
| 2026-12-02 | Two more ways home, without adding to the header: a "Home" line in the menu, and a "Back to the necklace" link at the foot of every page. | Owner, chat |
| 2026-12-02 | The parts of the necklace carry no visible labels. The home screen is meant to be explored. (Screen-reader names and the menu remain.) | Owner, chat |
| 2026-12-02 | Collections, journal articles, bridal stories and boutiques all have many entries, each of which can carry film. Our Methodology has a film showing the whole process. | Owner, chat |
| 2026-12-02 | All media and sections are optional. Removing any of them rearranges the layout; nothing leaves a gap. | Owner, chat |
| 2026-12-02 | A desktop layout is added to the preview: the piece centred on the home screen, the consultation button in the header, inner pages on two columns, the menu in two columns, the enquiry form as a side panel. (No answer is recorded. The layout went into the real site with the redrawn version.) | Owner asked, chat |
| 2026-12-02 | The preview shows each list with several specimen entries (collections, pieces, commissions, bridal stories, people) and the ten real journal titles, with a switch back to the empty state. Specimen entries exist only in the preview; the real Boutique still starts empty and nothing is seeded. | Owner asked, chat |
| 2026-12-02 | Gate 2 (the owner uploads real photographs and edits a page from a phone) is deferred, not passed: it needs a hosted admin, which needs the owner's Vercel account. The owner asked for the next phase to continue meanwhile. | Owner, chat |
| 2026-12-02 | Everything in the Boutique can be bought online. Delivery lead time for online orders is 2 weeks. Purchases over Rs 2,00,000 need the buyer's PAN or ID. | Owner, chat |
| 2026-12-02 | Order terms as recommended: prices include GST; insured courier with signature, cost built into the price; no refund on made-to-order; 7-day return on ready pieces if unworn with certificate. Wording to be confirmed with the accountant. | Owner, chat |
| 2026-12-02 | A piece's price is worked out from the live gold rate (source named by the owner: keralagold.com), plus the price of its diamonds, its coloured stones and labour, each entered in the admin when the piece is added. | Owner, chat |
| 2026-12-02 | History, in the owner's words: dealing in diamonds since 1975, formerly cutting diamonds, and 20 years in the jewellery field. This replaces "15+ years". | Owner, chat |
| 2026-12-02 | "Private consultation" joins the banned words. The working name "The Bench" is dropped. The sepia treatment for The Heritage stays. | Owner, chat |
| 2026-12-02 | An independent review found two critical and eight high findings in the foundation. All ten are fixed, eight of them with a test or a check that repeats the fault. See `docs/review-2026-12-02.md`. | Review |
| 2026-12-02 | Gold rate: read automatically from keralagold.com and applied, with a guard. If it cannot be read or moves more than 3% in one step, prices hold at the last good rate and the owner confirms on the dashboard. (Since 25 December they hold for three days, then a piece shows "Price on request"; the owner's yes to that is open, A19. The rate is confirmed on the page Gold rate.) The 22kt rate is converted to 18kt (and 24kt) by purity. | Owner, chat |
| 2026-12-02 | The price is shown with its breakdown: gold, diamonds, coloured stones, labour, GST, total. | Owner, chat |
| 2026-12-02 | Kochi PIN code is 682024. | Owner, chat |
| 2026-12-02 | WhatsApp opens each boutique's own number. | Owner, chat |
| 2026-12-02 | AI assistants may find and quote the site, and AI companies may train on it. | Owner, chat |
| 2026-12-02 | The owner will make the GitHub repository private. (Not done yet on 25 December.) | Owner, chat |
| 2026-12-02 | Film conversion for phones is added when the first real film is ready, not before. | Owner, chat |
| 2026-12-02 | Both boutiques open Monday to Saturday, 10:00 to 19:00. Engagement rings take 2 weeks. The city is written "Calicut". One email, info@kirthidiamonds.com, serves both boutiques. | Owner, chat |
| 2026-12-02 | The owner finds the design "too AI, not natural or made by a professional designer". A redrawn version is offered beside the current one (`prototypes/directions/src/c.html`): flat grounds, a book serif with a plain sans, no counters, no code-style capitals, no gradients or frosted panels, rectangular pictures, paper to read on. (Chosen the same day, next entry.) | Owner, chat |
| 2026-12-02 | The redrawn version is chosen and carried into the real site: flat grounds (a dark plate for the piece, paper for reading), Newsreader for headings with Instrument Sans for everything else, no counters, gradients, frosted panels or boxed cards, rectangular pictures, flat rounded buttons. | Owner, chat |
| 2026-12-02 | After a review asked for by the owner, the remaining generated habits are taken out of the preview and the real site: labels above blocks, counters on non-sequences, dot-joined strings, clipped captions, hover movement everywhere, scroll reveals, and the second-long swirl on every page change (it now plays only when leaving the necklace). The ground becomes the grey-blue card jewellery designers paint on, from the logo's diamond; reading pages use its palest tint. | Owner asked, chat |
| 2026-12-02 | Motion review, asked for by the owner: leaving the necklace takes about 0.6s instead of 1.7s and nothing plays from the keyboard; the necklace returns to whole faster than it changes; leftover transitions on layout properties are removed; hover colour changes apply only with a mouse; reduced motion keeps short fades. | Owner asked, chat |
| 2026-12-02 | The owner asks for the photographs and films on the house's Instagram page to be used. Twelve posts are visible without signing in; ten photographs from them are placed in the preview (collections, pieces, bridal stories). The preview's colours are retaken from those photographs: teak dark, kasavu cream, gold. This replaces the grey-blue ground in the preview only; the real site waits for the owner's approval and for the original files. | Owner, chat |
| 2026-12-02 | The owner supplies twelve original studio photographs of rings. They replace the stock stand-ins on the Boutique list, the piece page and the journal in the preview. The files stay out of the public repository. | Owner, chat |
| 2026-12-02 | A second home screen is added to the preview, to check the idea: the house's photograph of the diamond choker, with the parts of the choker and earrings as the way in; choosing one moves the picture in close and opens that page. It uses the small Instagram copy. The first version stays beside it. (Rejected the same day, next entry.) | Owner, chat |
| 2026-12-02 | A home screen built on the photograph of the diamond choker was tried in the preview and rejected by the owner: it does not work well, and the parts of the necklace are not carried into the page that opens. It is removed. The take-apart necklace stays as the home screen; it needs one of the house's necklaces photographed alone to replace the stock picture. | Owner, chat |
| 2026-12-02 | No face on the home screen. The home screen tells the story through jewellery itself: one necklace, or several articles of jewellery. | Owner, chat |
| 2026-12-02 | The home screen stays with the one necklace, taken apart. The owner will share more photographs; one of the house's necklaces, alone and face-on, replaces the stock picture. | Owner, chat |
| 2026-12-02 | The owner supplies a jeweller's rendering of a diamond necklace (by Crivelli) as the stand-in for the home screen. It is fitted to all seven states in the preview. It is another house's design: preview only, credited on screen, never on the real site. What it shows is the kind of picture wanted: a rendering of a Kirthi necklace on card, part finished and part drawn. | Owner, chat |
| 2026-12-25 | The owner asks for better motion graphics. Three versions are built in the preview on one shared engine and shown side by side; the real site is not changed until one is chosen. In all three the one necklace stays on one dark ground from page to page, and the part that was touched is carried into the page it opens. | Owner, chat |
| 2026-12-25 | The owner's photographs and films come from their computer through the shared Google Drive folder. As before, they stay out of this repository while it is public. | Owner, chat |
| 2026-12-25 | Hosting account: a Vercel team on the Pro plan is recommended, because Vercel's free plan does not allow business use and runs timed jobs only once a day (the gold rate is read hourly). Awaiting the account. | Recommendation; owner asked for the steps |
| 2026-12-25 | Fault found and repaired: on days with a single reading (20 of the first 25 days of December 2026) the gold rate page gives no "(Morning)" or "(Evening)", and the reader passed over those days, so prices would have stayed at an old rate. It now reads every kind of row, tested against the page as it stood on 25 December. Before noon, a missing rate for the day is no longer reported as a problem, because the day's rate comes out during the morning. | Checked against the live page |
| 2026-12-25 | Terms of the gold rate source: keralagold.com sets none for or against reading its rates, its robots.txt allows it, and it names neither a contact nor its own source. The merchants' association (akgsma.com) publishes the same 22kt figure on its home page, also without terms. | Checked on the sites |
| 2026-12-25 | Database recommended for hosting: Supabase in Mumbai, set up from inside Vercel; free while the owner tries the admin, US$25 a month from launch (the free plan keeps no backups and pauses after a week without use). Neon has no region in India. Awaiting the Vercel account and the owner's yes. | Recommendation |
| 2026-12-25 | The owner launches another project on 1 January 2027; after that this one has priority. Until then the work goes on without questions: whatever needs the owner is collected and waits, nothing that needs their yes is decided for them, and no gate is passed. | Owner, chat |
| 2026-12-25 | The automatic checks had never run on GitHub (they start only on a pull request or a push to main). They now also run on the working branch when a commit message contains [verify]. This is the only place where the pages are opened in Safari's engine. | Found while checking |

## Still open from Gate 0

Most of the questions in `docs/discovery/gate-0.md`, section 7, were answered on 2 December, see above. What is still open stands in `docs/decisions-needed.md`.

