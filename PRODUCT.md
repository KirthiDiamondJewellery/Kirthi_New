# Product

<!-- impeccable:product-schema 1 -->

Written from the owner's build brief of 2026-12-02 and his decisions in chat, without a separate interview, because the brief states it is the spec. Items the owner has not yet confirmed are marked "Open".

## Platform

web

## Stack

Next.js (App Router), React 19, TypeScript strict, Payload CMS 3.x with Postgres in the same app at `/admin`, media in object storage behind an image CDN, hosted on Vercel in the Mumbai region. Confirmed by the owner on 2026-12-02.

## Users

- **Visitors.** People in Kerala and the Malayali diaspora considering a significant diamond purchase: brides and their families, clients commissioning a bespoke piece, and buyers comparing certified diamonds. Most arrive on a mid-range Android phone on mobile data. They are deciding whether to trust this house with a large sum, so they look for proof: certification, process, real work, real people, a real address.
- **Staff.** Non-technical boutique staff and the owner, often on a phone, who upload photographs and film and edit every word without a developer.
- **The owner, Shekar.** Decision-maker. Reviews at each gate and approves every AI-extended asset by name.
- **Search engines and AI answer engines.** Treated as readers: they must receive the full content of every page without running JavaScript.

## Product Purpose

The website of Kirthi Diamond Jewellery, a designer-led bespoke diamond house with boutiques in Palarivattom, Kochi and Puthiyara, Calicut. It has three jobs:

1. Show the house's real work and the evidence behind it, and lead a visitor to a consultation, an enquiry, a purchase, a call, a WhatsApp message or directions.
2. Sell pieces online through the Boutique, with payment by Razorpay.
3. Be found and quoted, by search engines and by AI answer engines, for diamond, bridal and bespoke jewellery questions in Kerala.

Success: a visitor on a mid-range phone sees a fast, calm, distinctive site; the owner can change any word or picture from his phone; one command says whether the site is fit to ship.

## Positioning

A bespoke house whose difference is evidence. Diamonds above 0.30 ct carry a GIA or IGI report. Gold is BIS-hallmarked. Pieces are designed and made by named people in a workshop that can be shown. A chain jeweller cannot truthfully show its designer's drawings, its certificate for the stone in front of you, and the hands that set it.

Open: the certification threshold, hallmark purities (18kt, 22kt) and founding dates (house 2006, family trade 1975) are as published on the current site and await the owner's confirmation.

## Operating Context

- Purchases are considered and high-value. The website is one step in a process that usually includes a visit to a boutique and a consultation.
- Bridal commissions involve families, traditions and long lead times.
- A piece is usually one of a kind. Stock of one.
- Certificates (GIA, IGI), hallmarks (BIS), sketches, CAD renders and making-of photographs are working documents of the house and are part of what a client is shown.
- Staff photograph and film in the boutiques and workshop and upload from phones.
- Two boutiques, each with its own phone number and hours.

## Capabilities and Constraints

- Every page of the current site is covered, and every existing URL keeps working or redirects once.
- **The Boutique launches empty.** No product is migrated, recreated or seeded. The owner uploads every piece. Every place that lists pieces has a designed empty state and hides when there is nothing to show.
- **Online sales through Razorpay** (owner, 2026-12-02). Each piece can be set to buy online or to enquire. Open: delivery scope, tax display, returns terms, PAN collection threshold.
- **Nothing is created by AI from scratch.** AI may only extend a real professional photograph or film of Kirthi's work, people or premises, supplied by the owner, without changing a piece's design or a person's appearance. Every AI-extended asset is linked to its source, records the tool and what was done, and is published only after the owner approves it. No stock. Until real media exists for a slot, the slot shows a flat tonal block at the intended proportions.
- **Existing imagery is unverified** until the owner confirms it is a real Kirthi photograph.
- **Nothing is hard-coded.** Every word, image, navigation item, address, phone number and SEO field comes from the admin.
- **No invented facts.** Dates, addresses, phones, hours, certifications and policies come from the owner.
- Mobile is the primary interface: designed and tested at 360 to 390 px first.
- Performance budgets on a mid-range phone on throttled 4G: LCP at or under 2.5 s, CLS at or under 0.1, INP at or under 200 ms, public JavaScript at or under 170 KB gzipped on first load.
- A verification engine (`verify`) gates every change, every deploy and runs nightly.
- Terminology: "consultation" or "bespoke consultation". "The Boutique" is the shop. "Pieces", not products. "Kirthi Brides". "The Journal". "The Maison", "The Heritage", "Our Methodology".

## Brand Commitments

- Name: Kirthi Diamond Jewellery. "A bespoke diamond house."
- **Voice:** quiet, exact, unhurried. Plain statements. No superlatives. No exclamation marks.
- **Banned vocabulary:** "concierge", "private viewing", "private appointment". Open: whether "private consultation" joins the list.
- **Not a typical jewellery website.** The owner has ruled out: black and gold, script or high-contrast fashion serifs with wide letter-spacing, sparkle effects, auto-rotating hero carousels, "shop by category" tile grids, offer banners, trust-badge strips, pop-ups, model shots with stock gloss.
- **The existing website is not a design reference.** It is used only to understand what pages and content are required.
- The bar is the best websites in the world; the owner should be able to submit the finished site to Awwwards.
- At most two type families, self-hosted and subset.
- Logo: a PNG exists on the current site. Open: vector logo files and any brand colours from the owner.

## Evidence on Hand

- Copy of every current page, exported to `docs/discovery/data/copy/`. Raw material to restructure, not to reuse as is.
- Ten journal articles (190 to 500 words each).
- Two YouTube films referenced by the current site. Open: whether they are real Kirthi footage.
- Published facts awaiting confirmation: see `docs/discovery/gate-0.md` section 7.

Absent, and not to be fabricated:
- **No verified photograph or film of any piece, person, workshop or boutique exists in the project yet.**
- No pieces, prices, certificates or stone data.
- No bridal stories with consent. The one name on the current site is unconfirmed.
- No testimonials, press mentions, ratings or reviews.
- No author credentials beyond the name shown on the current journal.

## Product Principles

1. **Show the proof.** Certificates, grading data, drawings, process and people are primary content, not supporting detail.
2. **Only what is real.** Real photographs, real facts, real pieces. An honest gap is better than a convincing fake.
3. **The phone comes first.** If it is slow, cramped or awkward on a mid-range phone, it is wrong.
4. **The owner holds the pen.** Anything a visitor can see or a search engine can read is editable by staff, and hard to break.
5. **Every page ends in a next step.** Consultation, enquiry, purchase, WhatsApp, call or directions.

## Accessibility & Inclusion

WCAG 2.2 AA throughout. Touch targets at least 44 px. Everything works by touch and by keyboard. All motion respects `prefers-reduced-motion`. All content readable with JavaScript disabled. Film has captions and never plays sound without being asked.
