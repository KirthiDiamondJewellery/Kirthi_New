# Content model (proposal for Gate 0)

> A record of December 2026. Where it differs from the code, the code is right. Decisions: `docs/decisions.md`. What is still open: `docs/decisions-needed.md`.

Status: proposal. Nothing is built. Field lists follow section 7 of the brief; this file records structure, relationships and the rules that the CMS will enforce. It was also drawn as a diagram in FigJam for Gate 0. That drawing is no longer kept up to date, and nothing rests on it.

## Principles

- Only the fields needed to publish are required. Everything else sits in tabs and collapsed groups.
- Name, address and phone live once, in Site settings and Boutiques, and are rendered from there everywhere (pages, footer, structured data).
- Structured data, sitemap entries and social images are generated from fields. Staff never write JSON.
- Pieces and Collections start with zero entries. No seed, no sample data.

## Collections (many entries)

| Type | Public URL | Required to publish | Notes |
|---|---|---|---|
| Pieces | `/shop/[slug]` | name, slug, at least one image with alt text and provenance | Stones as rows. Certificate lab, number and file. Selling mode per piece: enquire or buy online. Price optional. |
| Collections | to confirm (see open questions) | name, slug | Ordered pieces, concept text, hero, blocks. |
| Journal articles | `/journal/[slug]` | title, slug, summary, direct answer, author, body | Blocks in body, FAQs, sources, related pieces and articles. |
| Bridal stories | `/brides/[slug]` | title, consent confirmation with document attached | Gallery, films, pieces worn, credits. Cannot publish without consent. |
| Bespoke case studies | `/bespoke/[slug]` | title, consent confirmation with document attached | Brief, sketches, making-of, finished piece. |
| Boutiques | `/kochi`, `/calicut` | name, address, geo, phone, hours | Holiday exceptions, parking, landmarks, team, galleries. |
| Pages | any path | title, slug | Ordered blocks. Covers Heritage, Methodology, Maison, Bespoke, Brides landing, Contact, Find a store, topic pages, 404, 500. |
| Policies | `/terms`, `/pages/policies`, `/pages/exchange-policy` | title, body | Dated, with last-reviewed date. |
| FAQs | `/faq` and wherever placed | question, direct answer | Category, detail, pages it appears on. |
| Authors | on articles | name, credentials | Portrait, biography. |
| People | Maison, boutiques | name, role | Portrait, biography, credentials. |
| Timeline entries | Heritage | year, title | Text, image or film. |
| Craft techniques | Methodology | name, explanation | Photographs, film. |
| Testimonials and press | where placed | source, text | Publication, date, link, logo. |
| Media | n/a | file, alt text, provenance | See provenance rules below. |
| Redirects | n/a | from, to | Single hop enforced. Created automatically when a published slug changes. |
| Enquiries | admin only | n/a | Stored form submissions: status, notes, assignment. |
| Users | admin only | email, role | Owner, editor, contributor. |
| Audit log | admin only | n/a | Who changed what, when. |

## Globals (one entry each)

Home page (reorderable sections, signature-moment media), Navigation (header, footer, mobile), Site settings (names, phones, WhatsApp, emails, social links, default SEO, analytics IDs, verification codes), Announcements, Banned vocabulary list.

## Shared blocks

Hero, rich text, image, image pair, gallery, film, image-and-text, pull quote, scroll sequence, process steps, before-and-after, certificate panel, specification table, comparison table, piece selection, journal selection, bridal story selection, commission selection, testimonial, FAQ group, people, timeline, craft techniques, boutique card, map, call to action, enquiry form, embed, spacer, divider. Each has width, alignment, background tone, caption, credit and a show/hide toggle. Selections that resolve to zero items render nothing.

## Media provenance (enforced in the CMS, not by convention)

| Provenance | Required fields | Can publish when |
|---|---|---|
| Original | photographer or source, date, alt text | all present |
| AI-extended from an original | link to source original in the library, tool, note of what was done, owner approval (by name, dated), alt text | all present and the source original still exists |

There is no third value. Deleting an original that has derivatives is blocked. Film also requires a real poster frame.

## Publishing rules

- Banned vocabulary check blocks publish and names the word and field.
- Alt text and complete provenance required on every referenced media item.
- Bridal stories and case studies require consent confirmation, with its paper, and a second tick when they show a picture extended with AI. When a client takes it back, one step takes the page down with every photograph no other page shows, and it cannot be published while that day stands in it.
- Slug locks after first publish; changing it creates a redirect.
- Publish triggers revalidation of every page that shows the document, sitemap update and IndexNow.

## Proposed additions beyond the brief

1. **Last-reviewed date on policies and FAQs**, shown publicly. Helps AEO and keeps policy wording honest.
2. **Per-boutique enquiry routing**: each enquiry is assigned to Kochi or Calicut by the visitor's choice, with separate notification addresses.
3. **Gold-rate and exchange-calculator content** exists on the current site (rates and percentages are stored in its CMS). Decision needed on whether the new site carries either. Not in the brief, so not planned unless the owner asks.
4. **A "facts" global**: founding year, family-trade year, certification threshold, hallmark purities, policy name. Pages reference these instead of retyping them, so they cannot drift apart.
5. **Custom Jewellery page, fully editable** (owner's instruction, 2026-12-02). The page is built from shared blocks, so the owner can add, remove, reorder and hide every part of it. Its details are stored as fields, not text in code:
   - Kinds of commission: a repeatable list (title, description, optional image, show/hide).
   - Commission steps: a repeatable list (title, description, optional image or film).
   - Lead times: a repeatable list (what it applies to, duration, condition such as "once the design is finalised"). Held in the facts global so the same figures appear on Custom Jewellery, Kirthi Brides, FAQs and policies without retyping. Starting values from the owner: solitaires 2 weeks; bridal sets 2 to 4 weeks once the design is finalised.
   - Pricing basis: one editable statement in the facts global. Confirmed by the owner: the certified diamonds and the weight of gold, plus making charges.
   - Headline, introduction, call-to-action label and enquiry context, SEO title and description, FAQ group.
6. **The same rule everywhere.** Headlines (including the home headline), navigation labels and order, the caption shown for each part of the necklace, opening hours, phone numbers and addresses are all fields in the admin. Nothing a visitor reads is fixed in code.
7. **Film everywhere, many entries everywhere** (owner's instruction, 2026-12-02). Collections, journal articles, bridal stories and boutiques each hold any number of entries, and each entry takes any number of films as well as photographs. Every page also has a "Main film" field; on Our Methodology it carries the film of the whole process. Film blocks can be placed anywhere in any page.
8. **Everything is optional; the layout closes up** (owner's instruction, 2026-12-02). No film, image, section or field beyond the few needed to publish is required. When something is left out or hidden, the page rearranges around what remains: no gaps, no empty frames, no placeholder. Every template is tested with each optional part removed.
