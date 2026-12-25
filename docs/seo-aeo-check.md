# Being found: Google, Bing and AI assistants

Checked 2026-12-02 against the foundation build (`phase-2-foundation`) and section 8 of the brief. Three lists: what is in place and tested, what was added in this check, and what is still needed, with who has to do it.

How AI assistants find a business, in short: they read the same pages a search engine reads, through their own crawlers or through a search index. ChatGPT search has a reader of its own, OAI-SearchBot, and sometimes uses other providers, Microsoft among them; Google's AI Overviews and AI Mode use Google's own index and need ordinary search eligibility and, in Search Console, the setting "Search generative AI" at "Include", which is where it starts; Claude and Perplexity run their own crawlers and search partners. So the work is: let every reader in, give each page a clear answer in plain HTML, state facts identically everywhere, and be mentioned by other sites. No special file makes a site appear in answers. `llms.txt` is cheap and harmless, but there is no good evidence it changes citations, so it is treated as a courtesy, not a strategy.

## 1. In place and tested by `verify`

| What | Where |
|---|---|
| Every page is complete HTML without JavaScript | Chromium pass with JavaScript off |
| One address per page: no capitals, no trailing slash, `www` to bare domain, all in one 301 | Addresses check |
| Unique title and description, canonical, one `h1` on every page | Crawl check |
| `sitemap.xml` built from published content with last-changed dates; nothing unpublished appears | Crawl and Boutique checks |
| Redirects editable in the admin; a renamed page leaves a one-hop 301 | Boutique check, integration tests |
| Structured data: Organization, WebSite, BreadcrumbList, JewelryStore, Product (no invented price, rating or review), BlogPosting, FAQPage | Structured data check, unit tests |
| Admin and API closed to crawlers and marked noindex | Security check |
| Lighthouse SEO 100 on the shell pages | Performance check |

## 2. Added in this check

| Gap found | What was done |
|---|---|
| `robots.txt` named only 9 AI agents | It now names 28 agents from 17 companies (table below), each admitted. Two switches in Site settings: one for assistants finding and quoting the site, one for model training. Google-Extended belongs to the second, and also decides whether the Gemini app looks the site up for its answers. |
| Preview and test copies were open to crawlers | Any deployment that is not the live site now disallows everything. |
| No sharing image on any page | A 1200×630 image is composed from the logo and name, over the default sharing photograph once one is uploaded. |
| No permission for large previews | Pages now allow full snippets and large image and film previews in results. |
| `llms.txt` listed three addresses and nothing else | It now carries the description, the facts (founding year, lead times, pricing basis), each boutique's address, phone and hours, every page with a one-line summary, each article's direct answer, and the questions and answers. All drawn from the same fields as the pages. |
| Organization data was name and logo only | Founding date, description, email, a contact point per boutique phone, and links to each boutique are added when they exist. |
| List pages had no list data | The Boutique and The Journal emit CollectionPage with an ordered ItemList when they have entries, and nothing when empty. |
| No feed | `/journal/feed.xml`, linked from every page. |
| IndexNow not built | Publishing a page notifies IndexNow (Bing, and through it Copilot). Needs a key in the live environment. |
| The icon was the tall logo file | Square site icon and Apple touch icon made from the logo. |
| Film and people had no structured data | Builders for VideoObject and Person, with tests, ready for the templates. |
| Nothing checked any of this | New `verify` check, "Found by search engines and AI assistants". |

### AI agents named in `robots.txt`

| Company | Finds and quotes the site | Fetches a page when a person asks | Collects text for training |
|---|---|---|---|
| OpenAI (ChatGPT) | OAI-SearchBot | ChatGPT-User | GPTBot |
| Anthropic (Claude) | Claude-SearchBot | Claude-User | ClaudeBot |
| Perplexity | PerplexityBot | Perplexity-User | |
| Google (Gemini, AI Overviews) | Googlebot | | Google-Extended, Google-CloudVertexBot |
| Microsoft (Copilot, Bing) | Bingbot | | |
| Apple (Siri, Spotlight) | Applebot | | Applebot-Extended |
| Meta (Meta AI) | | meta-externalfetcher | meta-externalagent |
| Amazon (Alexa) | Amazonbot | | |
| DuckDuckGo | DuckDuckBot | DuckAssistBot | |
| Mistral (Le Chat) | | MistralAI-User | |
| You.com | YouBot | | |
| Kagi | Kagibot | | |
| Cohere | | cohere-ai | cohere-training-data-crawler |
| Common Crawl | | | CCBot |
| ByteDance | | | Bytespider |
| Huawei (Petal Search) | PetalBot | | |
| Diffbot | | | Diffbot |

Any agent not named here is still admitted by the general rule. The names are from published lists and vendor pages as of this date; they change, so the list lives in one file (`src/lib/aiAgents.ts`) and should be reviewed twice a year. Some user-triggered fetchers do not consult `robots.txt` at all.

## 3. Still needed

### Blocking: must be settled before launch

1. **Cloudflare on the live domain: checked, not blocking.** An earlier version of this note said Cloudflare was turning AI crawlers away. That was an inference from decoy links found in Phase 0 and it was wrong as stated. On 2026-12-02 the live home page, the sitemap and all eleven journal addresses were fetched presenting as GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Googlebot and Bingbot: every one returned 200 with full text readable without JavaScript, and `robots.txt` admits them. The limit of that test: it came from one data-centre address using each crawler's name, and Cloudflare can treat verified crawlers differently. The decoy-link feature should still be reviewed by whoever holds the Cloudflare login, and at launch the new site should be confirmed in Bing Webmaster Tools and Google Search Console, which show what the real crawlers received.
2. **Search Console export.** Needed to redirect every address Google still knows, including old Wix ones. Without it, some existing rankings will be lost at the changeover.
3. **Facts that disagree on the current site.** AI assistants repeat inconsistencies. The PIN code (682024) and the years are settled; the PIN code is typed into the record of the boutique, the years into Facts. Only the name of the policy is open (B6).

### Content, built in Phases 4 and 5

4. Every topic section opens with a 40 to 60 word direct answer under a question-style heading. The field exists on articles and FAQs; the writing must follow it.
5. Named authors with real credentials and a public page each; visible published and updated dates.
6. Comparison tables (GIA and IGI, 18kt and 22kt) and numbered steps, as real HTML tables and lists.
7. Boutique pages with hours, map, directions, parking, landmarks and real photographs; coordinates filled in.
8. An FAQ page drawn from real questions customers ask at the boutiques.
9. Alt text on every image (enforced), captions and a transcript or summary beside every film, since crawlers cannot watch film.
10. Image and film entries in the sitemap, and VideoObject data on film pages.
11. If pieces are sold online: return policy and delivery details in Product data, which Google requires for full shopping results. Depends on the selling answers at Gate 0.
12. Internal links: every page within three taps of home, related articles and pieces on each page. `verify` already fails on orphans.

### Off the site: only the owner can do these

13. **Google Search Console and Bing Webmaster Tools**, verified for the domain, sitemap submitted to both. Bing matters more than its share of searches suggests, because Copilot reads its index, and ChatGPT sometimes does.
14. **Google Business Profile for each boutique**, with name, address, phone and hours identical to the site, real photographs, and replies to reviews. Also Bing Places and Apple Business (its name since April 2026). `docs/listings.md` goes through them one by one.
15. **The same name, address and phone on every listing**: Justdial, Sulekha, Instagram, Facebook, WedMeGood, WeddingWire and any other. The site states them once; the listings must match to the character.
16. **Mentions on other sites.** The strongest single signal for being cited by AI assistants is being written about elsewhere: local and wedding press, bridal blogs, trade bodies, GIA or IGI retailer listings if eligible. Real coverage only.
17. **Reviews** on Google, from real clients. The site will never invent ratings; Google's are shown where Google shows them.
18. **YouTube** for the workshop and bridal films, each described in words and linked to its page. Video is heavily used by answer engines.
19. An **IndexNow key**, entered in the live settings at launch. No verification codes are needed: Google is shown a line in the domain's records, and Bing takes the proof from Search Console (`docs/listings.md`, parts 2 and 4).

### Worth considering, not yet decided

20. A plain-text (Markdown) version of each article for AI agents that ask for one.
21. Malayalam versions of the boutique and contact pages, since many local searches are in Malayalam.
22. Google Merchant Center free listings, if pieces are sold online with prices.
