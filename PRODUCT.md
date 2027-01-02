# Product: the new website of Kirthi Diamond Jewellery

<!-- impeccable:product-schema 1 -->

This paper says what the new site is for, what it does today and what it does not do yet.

As of 26 December 2026. Written from the code of that day, from the owner's brief, and from what the owner has confirmed since. Decisions are in `docs/decisions.md`, open questions in `docs/questions.md`. While the repository is public, that second file is only a short note, and the full list lies outside it. Numbers such as A13 belong to `docs/decisions-needed.md`, which gives the reasons.

## In short

- It will replace the present website at kirthidiamonds.com.
- It has two sides: the pages that visitors read, and the admin, where the house writes them.
- It is built and tested, except for what stands under "What it does not do yet". It is not hosted, so nobody can visit it.
- 28 addresses of the present site stay. Four open without anything from the house: Home, The Boutique, The Journal and the request form. The other 24 open one by one, as the house publishes their texts. Each of them has a draft.
- Nothing can be bought on it yet. Visitors can ask for a consultation, or about a piece. Once the two boutiques are published in the admin, they can also call, or write by WhatsApp.

## Platform

web

## Users

Who the site is for. The list follows the pages that the brief asks for. There are no figures about visitors yet.

| Who | What they come for |
|---|---|
| Brides and their families | What the house has made, how long a set takes, where to come |
| Someone choosing a ring or another piece | The stones, the certificate, the gold, and how the price is made up |
| Someone who wants a piece made for them | How it goes, how long it takes, what the price rests on |
| Someone looking for a boutique | Address, opening hours, telephone, the way there |
| Search engines and AI assistants | The same text that people read, complete in the page |
| The owner and the staff | To change words and pictures from a phone, without help |

## What it is for

1. Bring people to the house: to a boutique, to the telephone, to a consultation.
2. Show the evidence, which the brief calls the real difference of the house: certificates, stones and weights, drawings, the workshop, the finished work.
3. Sell pieces online, with payment through Razorpay. The owner decided this on 2 December 2026. It is not built yet.
4. Stay in the house's own hands: staff change the content themselves, without a developer.

The brief says when it has succeeded. A visitor with a mid-range Android phone on mobile data sees a fast, calm, distinctive site that does not look like the website of a jewellery chain. The owner can change any word or picture from their phone. One command says whether the site is fit to go out.

## What it does today

### For visitors

| Page | What it shows |
|---|---|
| Home | The headline, a line about the house, and a list of its parts. A part is listed once its page is published. Below them, whatever sections the house puts there. |
| The Boutique | The collections, and the pieces, 24 on a page. While nothing is listed it says so and offers a consultation. |
| A piece | Photographs to swipe and enlarge, the drawing laid over the finished piece, with a handle to slide between them, a film, the piece turned round with a finger, metal, weight, stones, certificate with the way to the laboratory that confirms it, care, the price, with its parts when it follows the gold rate, and buttons to ask about it, by form or by WhatsApp with the name of the piece already written |
| A collection | Its idea, a photograph, films and its pieces |
| The Journal | Articles, 12 on a page. Each has a direct answer at the top and an author, and sources where they are given. |
| A boutique | Address, opening hours, holidays, telephone, WhatsApp, the way there, photographs, people |
| Pages of the house | The Heritage, Our Methodology, The Maison and others, put together from sections: texts, pictures, films, tables, questions |
| A bridal story | The couple's photographs, the pieces, the words of the house and their own. Only with their written consent |
| A commission | A piece made for one client: the idea, the drawing, the making, the finished piece |
| Policies | The wording, and the day it was last reviewed |
| The request form (`/contact`) | Name, telephone or WhatsApp, boutique, and what the visitor wants to talk about. Below it both boutiques with every way to reach them, once they are published. On every other page the same form opens from a button |

What the house leaves empty is left out, and the page closes up.

### For the house, in the admin

- Drafts save themselves. A preview shows them as on a phone, a tablet and a desktop screen. An entry can be published at a set time, and the first screen says what is planned and what did not happen. The last 50 versions are kept, to go back to. The home page, the settings, and the lists "Authors", "People", "Timeline", "Craft techniques" and "Testimonials and press" have no drafts: what is saved there counts on the site at once.
- When an entry, a photograph or a page of the settings is open on two screens, the older one cannot write over the newer one: nothing is saved from it, and it says who changed what it holds, and when. Whatever the house writes, from a piece to a quote, lies in a trash for 30 days when it is deleted, and can be brought back. Photographs, films, papers, requests, redirects and accounts are deleted for good.
- A link that would lead nowhere says so while it is being written, and is left out of the page.
- Three roles: owner, editor, and contributor, who writes drafts and cannot publish. A record says who changed which entry and when, who signed in, and who opened a request.
- It refuses to publish a word the house does not use, a gap in square brackets that nobody has filled in, a link to a page that does not exist, a picture without a description or its origin, a picture extended with AI that the owner has not approved, and the story of a client without the consent ticked and the signed paper attached.
- The words of a client, entered under "Testimonials and press" or in their story or commission, appear nowhere until the house has ticked that the person agreed. The section "Pull quote" asks for no tick, so the words of a client do not belong there. When a client takes back their consent, the button "The client no longer agrees" takes the story down, and with it every photograph and film in it that no other page shows. Those that are shown elsewhere too are listed, and the house decides about them.
- For somebody who asks what the house holds about them, one look searches every list, and an answer to them is written from what was found, for staff to copy. A request can carry the right name and number beside what was sent, and a tick that it is not used any more, with the day on which the site deletes it.
- The library keeps a web version of each photograph, at most 2,880 pixels on the longer side. The camera's own files stay with the house. What is said in a film stands on it as captions, from a file or as pasted text. A film with sound goes on the site only with them, or when somebody has ticked that nobody speaks in it. A film can also lie on YouTube or Vimeo: then a photograph of the library stands for it. The place and the hour that a phone writes into its pictures and films do not reach the site. A film that still tells its place is refused.

### By itself, once it is hosted

- Reads the gold rate every hour from 8:45 to 18:45, and works out the prices. A step of more than 3% waits for a person's yes. When the rate is more than three days old, a piece priced by it shows "Price on request".
- Stores each request before it thanks the visitor, then mails it to the boutique, once a mail service is connected. If a mail does not go out, the admin says so.
- Leaves out a photograph after the last day on which it may be used. Every page is made new at night, so that a page nobody has opened for a week is right too.
- Keeps the lists that search engines and AI assistants read, and sends old addresses to their new page once that page is published.
- Notes its own faults for the owner. A page that cannot be shown says that the fault is the site's, and gives the telephone numbers of the boutiques.
- Is opened every night by a program that looks at every page and writes to the house when something is wrong, once that is switched on (runbook, "The nightly check").

### For whoever looks after the site

One app: Next.js 16 for the pages, Payload CMS 3 for the admin, with a Postgres database. The owner chose Vercel in Mumbai as host.

`pnpm verify` is the one command. It builds a copy, opens every page at six widths and writes a report. The last complete run, on 26 December on GitHub's machines: 39 checks passed, none failed, and 3 wait for something that does not exist yet, two for real photographs and one for the finished home page. It takes 18 minutes there.

`pnpm load:texts <folder> write` puts the prepared texts into the admin as drafts. Without `write` it only says what it would do (`docs/launch.md`, Part 2, step 9).

## What it does not do yet, and why

**Waits for the owner**

| Not yet | Why |
|---|---|
| Be visited, by the public or by the owner on their phone | The hosting account is not open yet. |
| Open the 24 addresses | Drafts are written for all of them: the pages of the house, ten articles, and the policies for a site that does not sell yet. They wait for the owner's yes and for answers to short questions. The terms, the privacy page and the exchange policy also need the accountant or a lawyer. |
| Show bridal stories and commissions | Their pages are ready. They stay empty until a client has agreed in writing. |
| Show real pictures | Twelve photographs of rings have come. Necklaces, both boutiques, people, the workshop and film are missing. |
| Send mail | No mail service is connected (A11). Requests are kept in the admin. |
| Sell online | Designed, not built yet. To open, it needs the Razorpay account, the final terms and the accountant's answers. |
| Have the necklace on the home page, and more movement | Three versions are being made, and the owner chooses one, or none. The necklace also needs its photograph. |
| Ask for a second step at sign-in | Built and switched off. Who is asked for it is not decided (A13). |
| Count visitors | Not decided (A20). Search Console shows how many come from Google. |
| Say under the request form what happens to the data | The owner decides the sentence, and how long requests are kept (`docs/questions.md`). Until then the site deletes only those for which staff have set a day. |

**Waits for whoever looks after the site**

| Not yet | Why |
|---|---|
| Take signed papers | The store with a lock is built, and waits for its key from the host (`docs/runbook.md`, "The locked store for papers"). Until then the admin refuses a signed paper, because the other store opens a file to everybody who has its address. |
| Make lighter copies of films for phones | The owner has put it off until the first real film is ready. |
| Show its speed with real photographs | So far only a small test picture was used: 1.6 to 1.8 seconds measured, up to 3.2 estimated. The hosted site will tell (A17). |
| Let the house change every word | Titles and introductions of The Boutique, The Journal and Contact, and what the first two say while nothing is listed, can be written in the admin, under Pages. How a bridal story, a commission and the page of a boutique end is written under Navigation, "How a page ends". Still in the code: headings inside pages, the words on some buttons, the labels of the form, the error pages. |

**Boxes in the admin that do nothing on the site yet**

- Home page: "The piece shown on the home page", "The drawing of that piece", "Prompt title", "Prompt text", and in the list of parts "Part", "Position across (%)" and "Position down (%)"
- Navigation, in the menu: "Links beneath it", "Featured image"
- Settings: all of Announcements. In Site settings "Logo", "Short name", "Default title", "Analytics ID", "Sites that may be embedded", and "Network" under "Social links". In Facts "Terms for online orders", "Exchange policy name"
- Pieces: "Role" of a picture unless it is "Hero" or "Sketch". Articles: "Tags". Questions: "Category", "Last reviewed", and "Detail" where the question stands under an article. Press mentions: "Publication logo"
- Sections: under "Layout" of a spacer or a divider everything but "Hide this section"

Other boxes show on no page and are told to machines only. Search engines read "Founded year" in Facts, "Default description", "Google verification", "Bing verification" and the addresses under "Social links" in Site settings, and "Latitude" and "Longitude" of a boutique. The price that stands on the page of a piece is told to them as well, however the piece is sold: "How it is sold" does nothing until online buying is open. The file for AI assistants, `llms.txt`, holds "Founded year", "Family in the diamond trade since", "The house, in a sentence" and "Hallmark statement" from Facts, and "Default description". "Certification statement" stands in it too, and below the certificate of a piece.

**Meant that way:** no page asks another website for anything by itself. A film on YouTube or Vimeo and a map of Google come only when a visitor presses a button, and a line beside it says who then learns of it. No other website can be shown in a page. A film that is uploaded has up to 200 MB.

`tests/int/effectSections.int.spec.ts` writes into every box of every section and looks whether the page shows it. A new box without effect makes it fail.

## Rules that stay

- Only real photographs and films. AI may extend a real one, never make one. The original stays in the library, the tool is named, the owner approves, and the piece and the people in it are not changed.
- Nothing is invented: no names, dates, figures or awards. One date still waits: the year 2006 stands ready on the home page and in Facts, and is not confirmed (B7).
- The Boutique starts empty. The house enters every piece itself.
- Every page has a next step: a consultation, a question about a piece, WhatsApp, a call, the way there.
- The voice is quiet and exact. The admin lists the words the house does not use. The shop is The Boutique, its goods are pieces, a meeting is a consultation or a bespoke consultation.
- Not a typical jewellery website: no black and gold, sparkle, pictures that turn by themselves, category tiles, offer banners, rows of badges, pop-ups or stock models. The present website is not a model for the design.
- The phone comes first. Whatever is tapped is at least 44 pixels high. Only a link within running text is as high as its line.
- Every page can be read with a keyboard, with a screen reader, and without JavaScript, the small programs that run in a browser. The measure is [WCAG 2.2](https://www.w3.org/TR/WCAG22/), level AA, the published guidelines for accessible websites.
- Fast on a mid-range phone with a slow 4G line: the main content within 2.5 seconds (LCP), an answer to a tap within 200 milliseconds (INP), a layout that hardly moves while it loads (CLS at most 0.1), at most 170 KB of JavaScript (149 KB in the last run), a main picture of at most 200 KB.

## To keep this paper true

When something under "not yet" is done, take it out there and add it above. A design tool reads the comment under the title, the word under "Platform" and the table under "Users". Leave those three where they are.
