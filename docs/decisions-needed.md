# Decisions still needed

> **Answered on 2026-12-02** (see `docs/decisions.md`): A1 to A6, A8 to A10, A12, A14 to A16, B1, B2, B3 (city name), B4, B5, B11. A6 changed: the owner wants a live gold rate that sets prices, which is now built.
>
> **Still open:** A7 (`/about`), A11 (mail service details), A13 (two-step sign-in), A17 (how speed is judged), A18 (the 18kt gold rate), A19 (how long an old gold rate counts), A20 (counting visitors), B3 (official boutique names), B6 to B10, B12, B13, and everything in section C.

Written on 2 December 2026; A18 to A20 on 25 December. Each choice in section A has a recommendation and the reason for it. Answers are recorded in `docs/decisions.md` as they are given.

## A. Choices (a recommendation is enough to proceed)

| # | Decision | Recommendation | Why |
|---|---|---|---|
| A1 | Deliver in India only, or abroad too | India only at launch | Export of jewellery brings customs, insurance and payment rules that are a project of their own. |
| A2 | Which pieces can be bought online | Each piece is "by enquiry" unless you switch it to "buy online". Keep online purchase to pieces under ₹2,00,000 at first. | Purchases over ₹2,00,000 need the buyer's PAN recorded. Keeping below that at first avoids collecting PAN in checkout. Your accountant can say whether a purchase of exactly ₹2,00,000 needs it too. |
| A3 | Prices shown with GST | Yes, inclusive, with "including GST" beside the price | A visitor should see what they will pay. |
| A4 | Delivery of online orders | Insured courier, signature on delivery, cost borne by the house and built into the price | Simplest promise to make and keep. |
| A5 | Returns for online orders | No refund for made-to-order pieces. For ready pieces, a short return window (say 7 days, unworn, with certificate) and otherwise the exchange terms of your existing policy. | Indian consumer rules expect a stated returns policy for online sales. Needs your accountant's or lawyer's eye. |
| A6 | Gold-rate display and exchange calculator from the current site | Leave both out | Neither is in the brief, and a displayed rate that is a day old is a liability. |
| A7 | `/about` | Keep sending it to The Maison | That is what it does today, and Google knows it. |
| A8 | AI assistants and training | Allow both | Being found and quoted is the purpose. The switches are in Site settings if you change your mind. |
| A9 | Add "private consultation" to the banned words | Yes | The brief asks for "consultation" or "bespoke consultation"; the current site uses "private consultation" in several places. |
| A10 | "15+ years" on the current site | Remove | It contradicts both 2006 and 1975. The two dates say it better. |
| A11 | Email for enquiry notifications | Send through a sending service, Zoho CPaaS (₹150 plus tax for 10,000 mails, to be used within six months) | On 2 December the advice was the house's own mailbox. Microsoft ends that kind of sign-in from January 2027, Zoho Mail forbids automatic mails, and buying online needs more mails than a mailbox is made for. `docs/mail.md`, section 3. |
| A12 | Film conversion for phones | Start without a conversion service. Short silent loops are uploaded as small files; long films wait until the first real film exists, then add Mux. | No monthly cost before there is film to convert. |
| A13 | A second step at sign-in: nobody, the owner, or everybody | Everybody, before the first customer writes. It is built and switched off: Settings, Site settings, **Signing in and the record**. After the password the site then asks for a code from an app on the phone. Until it is on: a long password, a lock after five wrong tries, and the record of changes. | From the first deployment on, anybody who knows the address can open the sign-in page. Editors see the names and numbers of customers just as the owner does, so a password of theirs that somebody finds out does the same harm. |
| A14 | The sepia treatment for The Heritage part of the necklace | Keep, pending your view | It was never confirmed. |
| A15 | The working name "The Bench" for the design idea | Drop it | The design moved away from the workbench idea; the name no longer describes it. |
| A16 | Make the GitHub repository private | Yes, now | It is public. The security notes about the live site are being kept out of it for that reason. |
| A17 | How page speed is judged | Measure with throttling really applied, report Lighthouse's own estimate beside it, and settle it on your phone against the hosted site | The two methods disagree on pages with a large photograph (about 1.7 s measured against about 3 s estimated on this machine). |
| A18 | Where the 18kt gold rate comes from | Take the merchants' association's own 18kt figure (akgsma.com) and keep keralagold.com for 22kt, each checking the other | On 25 December 2026 the association gives ₹9,545 a gram for 18kt. Worked out by purity from the same 22kt rate, as the site does now, it is ₹9,550. The difference is small, but customers compare, and your boutiques may quote the association's figure. |
| A19 | How many days an old gold rate may go on making prices when no newer one is read | Three days, then "Price on request" until a new rate is read or typed | A price worked out from an old rate can cost the house money, and more so once pieces are bought online. The number can be changed in the admin, under Gold rate. |
| A20 | Are visitors counted? | Not at the start. If the house wants to know more, the host's own counter | Search Console shows how many people come from Google and what they looked for. The host's counter says which pages are opened and how often. It sets no cookie, and no second company is told anything. It has to be switched on at the host, built in, and named on the privacy page. Until you say so nothing is counted, and the admin has no box for it. |

## B. Facts only you can give

| # | Fact | Current evidence |
|---|---|---|
| B1 | Kochi PIN code | 682025 in one place on the current site, 682024 in another |
| B2 | Which number is the WhatsApp number | Kochi +91 98470 86990, Calicut +91 98470 86002 |
| B3 | Official name of each boutique, and "Calicut" or "Kozhikode" | Both spellings appear |
| B4 | Opening hours | Kochi Mon to Sat 10:00 to 19:00; Calicut Mon to Sat 09:30 to 19:30 |
| B5 | Email addresses: one, or one per boutique | info@kirthidiamonds.com |
| B6 | The policy's name and terms: exchange, buyback, or both | Named differently in different places |
| B7 | Founding year 2006 | As published. "Dealing in diamonds since 1975" and "20 years in the jewellery field" are your own words of 2 December; the year itself is not confirmed. |
| B8 | Diamonds above 0.30 ct certified by GIA or IGI; gold BIS-hallmarked in 18kt and 22kt | As published |
| B9 | Journal author's credentials | Shown as Shekar Menon, no credentials |
| B10 | Are there six more journal articles beyond the ten found | Brief says sixteen |
| B11 | Lead time for engagement rings | Solitaires 2 weeks; bridal sets 2 to 4 weeks |
| B12 | Is the "Anjali & Karthik" bridal story real, with consent | It has no image on the current site |
| B13 | Are the two YouTube films real Kirthi footage | `cGrZrg3_BQw`, `GQiip82DaWg` |

## C. Things to supply or do

1. **A Vercel account** (or access to yours). Needed to host the admin so you can try it on your phone, which is Gate 2.
2. **Cloudflare:** have whoever holds the login review the decoy-link ("AI Labyrinth") setting on kirthidiamonds.com. A test on 2026-12-02 found the live site is not blocking AI crawlers, so this is a review, not an emergency.
3. **Search Console export** of indexed addresses.
4. **Razorpay:** confirm the account exists with KYC complete; keys go in through the secure form.
5. **Real photographs and film.** Pieces, workshop, hands and tools, drawings, certificates, both boutiques, people. The home page needs one of the house's necklaces, photographed alone and from the front. Twelve photographs of rings have come.
6. **Google Business Profile, Bing Places, Apple Business, Bing Webmaster Tools** (see `docs/listings.md`).
