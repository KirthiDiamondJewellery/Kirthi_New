# Reference study: Awwwards winners at phone width

> A record of December 2026. Where it differs from the code, the code is right. Decisions: `docs/decisions.md`. What is still open: `docs/decisions-needed.md`.

Phase 1, step 1. Written before any design work, as the brief requires.

## How this was done, and its limits

- **Source of the list.** Awwwards refuses connections from the build environment, so its listing pages (Sites of the Year, Month and Day; luxury, fashion, architecture, e-commerce, culture) were read through a separate fetch on 2026-12-02 and the winners' own sites were then opened directly. Awwwards' Mobile Excellence listing returned no results that day, so no site here is cited as a Mobile Excellence winner.
- **Award labels.** Awwwards' listing pages call an entry "Site of the Month"; the same entry's detail page shows a "Site of the Day" badge with a date. Both are given as shown.
- **How the sites were used.** Each of 19 sites was opened in Chromium at 390 x 844 with touch enabled, left to load, scrolled seven times, and its menu opened. Screenshots were taken at each step and looked at one by one (`reference-study/sheet-0.png` to `sheet-4.png`). Typography, libraries, scroll behaviour, menu semantics and page weight were read from the page (`reference-study/measurements.json`).
- **What that cannot show.** This was an automated browser, not a hand on a phone. Touch feel, gesture physics, sound and hover could not be judged. Hover does not exist at phone width; where a desktop hover language is discussed it is noted as not observed. The owner or a person on the team should handle five or six of these on a real phone before Gate 1.
- **Four sites could not be studied.** Santioni Spirits showed "Your browser is not supported". Spyker Cars rendered a blank page. Siena Film Foundation stayed on its "Enter" gate. Prägen Hätlen stayed on its loading screen for the whole visit. They are listed for completeness and count as evidence for one of the rejected patterns.
- **Weight figures** are bytes reported by the server for everything requested during the visit, on a fast connection with no throttling. They show relative cost. They are not a Lighthouse score.

## The sites

| # | Site | Award as shown by Awwwards | Type |
|---|---|---|---|
| 1 | [Lando Norris](https://landonorris.com/) | Site of the Year 2025 (detail: SOTD Nov 17, 2025) | Personal brand, store |
| 2 | [Messenger](https://messenger.abeto.co) | Site of the Year 2025 (detail: SOTD Nov 10, 2025) | Interactive piece |
| 3 | [ERA Residence](https://www.era-residence.com/) | Site of the Month Aug 2026 | Luxury property |
| 4 | [Son Daven](https://sondaven.com/en) | Site of the Month Jun 2026 | Resort |
| 5 | [Floema](https://www.floema.com/en) | Site of the Month May 2026 | Urban furniture maker |
| 6 | [GQ and AP: The Extraordinary Lab](https://www.gq.com/sponsored/story/the-extraordinary-lab) | Site of the Month Mar 2026 | Watchmaker editorial |
| 7 | [The Renaissance Edition](https://www.shopify.com/editions/winter2026) | Site of the Month Feb 2026 | Product editorial |
| 8 | [Montfort](https://mont-fort.com/) | Site of the Month Jun 2025 | Corporate |
| 9 | [Tracing Art](https://www.getty.edu/tracingart/) | Site of the Month Jul 2025 | Museum collection |
| 10 | [Belgrade Arbor](https://belgradearbor.rs/en) | Site of the Day Oct 17, 2026 | Architecture, property |
| 11 | [SANTAL](https://santalarch.com) | Site of the Day Nov 15, 2026 | Architecture practice |
| 12 | [Where Opportunity Takes Root](https://opportunity.waltonfamilyfoundation.org/) | Site of the Day Nov 28, 2026 | Foundation, editorial |
| 13 | [Lama Lama](https://lamalama.com/) | Site of the Month Jul 2026 | Agency, e-commerce |
| 14 | [Immersive Garden](https://immersive-g.com/) | Site of the Month Jan 2025 | Studio |
| 15 | [Terminal Industries](https://terminal-industries.com) | Site of the Month Sep 2025 | Product |
| 16 | [Santioni Spirits](https://santionispirits.com/) | Site of the Month Oct 2026 | Not viewable |
| 17 | [Spyker Cars](https://www.spykercars.com) | Site of the Day Oct 30, 2026 | Not viewable |
| 18 | [Siena Film Foundation](https://siena.film) | Site of the Month Mar 2025 | Stopped at entry gate |
| 19 | [Prägen Hätlen](https://www.pragenhatlen.com/) | Site of the Day Nov 27, 2026 | Stopped at loader |

## Notes on each site studied

### 1. Lando Norris
- **Memorable:** one portrait filling the phone screen, with small 3D objects orbiting the face. One image, one idea, nothing else competing.
- **Navigation:** a store button top left and a single menu control top right. Both sit in bordered squares that read as tappable.
- **Typography:** two families (Mona Sans, Brier). A wide sans wordmark against a tight condensed one. Body text about 13.5 px, which is small.
- **Image and film:** photography shown large, then scattered at different scales down a muted green page with captions as place and year. A helmet archive is a strict two-column grid of cut-out objects on black, each labelled with name and year.
- **Scroll:** natural. Seven wheel steps moved the page the full expected distance. Smooth scrolling (Lenis) is present but does not change speed.
- **Loading:** content visible in about 1.1 s.
- **Cost:** 7.5 MB, 122 requests, 21 canvas elements. The 3D is heavy but arrives after the portrait.

### 2. Messenger
- **Memorable:** a small hand-drawn world you play in. The loading mark is a sketched envelope.
- **Navigation:** none. A single "Begin" button.
- **Scroll:** the page does not scroll; it is a canvas.
- **Loading:** a blank white screen with a small loader for several seconds.
- **Cost:** 5 MB. Nothing readable without JavaScript.
- **Relevance:** low. Useful only as proof that a hand-made mark carries more warmth than a spinner.

### 3. ERA Residence
- **Memorable:** colour used as chapters. Aubergine loader, deep blue hero, pale blue second screen, cream third. Each scroll changes the room you are in.
- **Navigation:** the word "Menu" with three dots. The open menu is a full aubergine screen titled "The Menu" with four centred links. Four links only.
- **Typography:** three families: a condensed serif for headlines, a script for one word, an extended sans for labels. The script overlapping the serif is the signature. Body text is 10 px, too small to read comfortably.
- **Image and film:** one large photograph of the building, then drawn lines and maps. Eight videos on the page.
- **Scroll:** slowed. Seven wheel steps moved only two thirds of the expected distance, so the site controls scroll speed.
- **Loading:** a branded loader, then main content at about 9 s.
- **Cost:** 41 MB, of which 37 MB is video. Layout shift score above 1.0, far outside the 0.1 limit. A cookie bar covers the lower third of the phone until dismissed.

### 4. Son Daven
- **Memorable:** a loader that counts while a small animal is drawn in vertical strokes, with the place speaking in the first person ("I am a valley of peace"). The same stroke pattern returns later as a full-screen graphic.
- **Navigation:** hamburger left, wordmark centre, language right. The open menu shows the investment figures over the hero photograph.
- **Typography:** two cuts of one family. A stencil-like display face that looks carved. Body text 10 px, uppercase, hard to read in long paragraphs.
- **Image and film:** one aerial film of the resort at dawn, full screen, then flat sand-coloured pages of text.
- **Scroll:** natural speed.
- **Cost:** 6 MB, 1.7 MB of JavaScript, 16 canvas elements, 24 third-party hosts.

### 5. Floema
- **Memorable:** restraint. A warm off-white page, one sentence in the middle: "Spaces for people, made for life."
- **Navigation:** logo, language, one combined menu-and-search control.
- **Typography:** one family (Zimula), sentence case, about 15 px body.
- **Loading:** the sentence is visible immediately.
- **Cost:** 18.5 MB, 152 requests. A third-party cookie consent dialog covered the whole phone screen for the rest of the visit, so nothing below the first screen was seen. It respects reduced-motion preferences.

### 6. GQ and Audemars Piguet: The Extraordinary Lab
- **Memorable:** a watchmaker's technical world drawn as white wireframe on black, with the title set in thin capitals broken across four lines.
- **Navigation:** none visible. "Click anywhere to enable sound."
- **Typography:** thin sans for display, Garamond for reading.
- **Scroll:** the page does not scroll; it is a canvas that needs a tap to begin.
- **Loading:** a black screen with a thin progress line between the two logos for several seconds.
- **Cost:** 49 MB, 388 requests, 6 MB of JavaScript, 79 third-party hosts. The heaviest site in the study. It respects reduced-motion preferences.
- **Relevance:** the drawing style, technical line work used as atmosphere, is close to what a certificate or a CAD drawing could do for Kirthi. The delivery is the opposite of the brief.

### 7. The Renaissance Edition (Shopify)
- **Memorable:** a classical painting with a skateboard dropped into it. Old and new in one frame, and the title inside a thin drawn rectangle.
- **Navigation:** a persistent top bar with one action button and a real menu button. The open menu is a real dialog: a plain list of twelve sections, each numbered in Roman numerals at the right edge.
- **Typography:** a grotesque for interface, a serif italic for section openers ("Complexity, delegated"). Sentence case throughout.
- **Image and film:** product screens shown as tilted cards on a pale ground. Twelve videos, loaded as you reach them.
- **Scroll:** natural speed, on a very long page (55,000 px).
- **Loading:** the title appears first on black, then the painting fades in around it. Main content at about 2 s.
- **Cost:** 12 MB over the whole visit, about 1 MB of JavaScript.

### 8. Montfort
- **Memorable:** a mountain in cloud, the mark and name centred, and a small "Swipe down" cue. Calm, cold, exact.
- **Navigation:** group name left, a numbered "Menu" right. The menu lists the divisions.
- **Typography:** two geometric sans families, wide letter-spacing in capitals. Statements set large in capitals fill the screen one at a time.
- **Image and film:** a single 3D mountain you descend through. Text sits directly on the image.
- **Scroll:** natural speed. Uses the browser's view transitions.
- **Loading:** a blank white screen first, then content at about 1.1 s.
- **Cost:** 21 MB, of which 9.7 MB is images. It respects reduced-motion preferences.

### 9. Tracing Art (Getty)
- **Memorable:** the collection itself is the interface. Dozens of small artworks scattered like a table of prints; tap one and it becomes large with its provenance beneath.
- **Navigation:** the institution's name centred, one menu button that opens an "About" panel as a card over the page. A year marker ("1669") sits at the bottom edge and changes as you move.
- **Typography:** a serif for reading at about 16.6 px, a sans for captions. Captions are small, grey, and carry title, artist, credit and rights.
- **Image and film:** artworks only, never cropped, never decorated.
- **Scroll:** the page captures scroll to move through time.
- **Loading:** the word "Getty" alone on white. Content at about 0.6 s.
- **Cost:** 2.1 MB and 5 KB of JavaScript reported. The lightest serious site in the study.
- **Relevance:** the highest. Evidence shown as the design, captions that carry facts, a time marker.

### 10. Belgrade Arbor
- **Memorable:** it opens on the architect's pencil drawing of the building, then the photograph arrives inside an irregular cut-out shape on dark green.
- **Navigation:** a rounded bar that holds the logo and a real button labelled "Open navigation menu".
- **Typography:** a serif for headings (66 px on phone), Work Sans for body at 20 px. The most readable body text in the study.
- **Image and film:** drawing first, then building, then a full-height photograph of a curtain with text over it. Seven videos.
- **Scroll:** natural speed.
- **Loading:** a percentage counter under the mark, then content at about 1.7 s.
- **Cost:** 12 MB, 9.5 MB of it video. Layout shift 0.

### 11. SANTAL
- **Memorable:** words as architecture. "Shapes", "Perception", "Touch", "Hear" printed on the faces of wireframe volumes you move through.
- **Navigation:** a plus sign left, "Menu" right. The open menu is a short right-aligned list with the address and email beneath and the name set huge along the bottom edge.
- **Typography:** one family, Helvetica.
- **Scroll:** slowed to about two thirds of normal.
- **Loading:** a sentence instead of a spinner: "Until it becomes whole". Main content at about 9 s.
- **Cost:** 16 MB, 252 requests.

### 12. Where Opportunity Takes Root (Walton Family Foundation)
- **Memorable:** the headline assembles out of photographs. Small pictures sit on and between the words of the title.
- **Navigation:** a real button, "Open menu", 48 px square. The open menu is a real dialog: four numbered chapters, each with a one-line description, then three utility links.
- **Typography:** a compressed serif for the title at 59 px, a sans for body at 16 px.
- **Image and film:** documentary photographs at small sizes with coloured squares, lots of white.
- **Scroll:** natural speed. One sentence per screen in the opening.
- **Cost:** 1.8 MB. Fifteen canvas elements but no WebGL. Layout shift 0.02.
- **Relevance:** high. The best menu in the study, and it is the second lightest.

### 13. Lama Lama
- **Memorable:** loud. Red film behind a heavy headline.
- **Navigation:** a real menu button. The open menu is a list of rows with two action buttons at the bottom of the screen, within thumb reach.
- **Scroll:** the page captures scroll.
- **Cost:** 17 MB, 24 videos.
- **Relevance:** low for tone. Useful for the two actions at the foot of the menu.

### 14. Immersive Garden
- **Memorable:** a white plaster relief that the page seems carved from. Flowers and figures in low relief sit behind the text and catch light as you move.
- **Navigation:** "Menu" top right, a sound toggle bottom right, "See all projects" bottom left. Three fixed corners.
- **Typography:** a Times-like serif at 28 px for statements, a small sans for labels.
- **Scroll:** the page captures scroll.
- **Loading:** name, one line, and a counter from 0 to 100. Main content at about 13 s.
- **Cost:** 33 MB, 23 MB of it images.

### 15. Terminal Industries
- **Memorable:** one photograph of a truck at dusk, then a clean white grid.
- **Navigation:** a rounded bar with logo and a real "Toggle menu" button. The open menu slides in from the right with four expandable groups and three stacked action buttons at the bottom.
- **Typography:** Suisse for text, a mono for labels. Body labels at 11 px.
- **Scroll:** natural speed.
- **Cost:** 37 MB and 974 requests, mostly an image sequence. Layout shift 1.0. It respects reduced-motion preferences.

## Measured cost

| Site | Total | JavaScript | Video | Requests | Main content (fast link) | Layout shift | Scroll |
|---|---|---|---|---|---|---|---|
| Tracing Art | 2.1 MB | 5 KB | 0 | 298 | 0.6 s | 0.005 | captured |
| Walton | 1.8 MB | 639 KB | 0 | 111 | 5.3 s | 0.021 | natural |
| Messenger | 5.0 MB | not reported | 0 | 116 | not measured | 0.004 | none |
| Son Daven | 6.1 MB | 1.7 MB | 2.7 MB | 151 | 1.1 s | 0.002 | natural |
| Lando Norris | 7.5 MB | 171 KB | 0 | 122 | 1.1 s | 0 | natural |
| Belgrade Arbor | 12.0 MB | 609 KB | 9.5 MB | 86 | 1.7 s | 0 | natural |
| Renaissance Edition | 12.1 MB | 977 KB | 3.8 MB | 197 | 2.0 s | 0 | natural |
| SANTAL | 16.4 MB | 254 KB | 0 | 252 | 8.9 s | 0 | slowed |
| Lama Lama | 17.1 MB | 723 KB | 15.2 MB | 222 | 5.3 s | 0 | captured |
| Floema | 18.6 MB | 465 KB | 0 | 152 | 3.1 s | 0.034 | natural |
| Montfort | 21.1 MB | 433 KB | 0 | 65 | 1.1 s | 0 | natural |
| Immersive Garden | 32.8 MB | 295 KB | 3.6 MB | 167 | 12.9 s | 0 | captured |
| Terminal | 36.6 MB | 344 KB | 10.0 MB | 974 | 4.0 s | 1.0 | natural |
| ERA Residence | 40.9 MB | 563 KB | 36.8 MB | 90 | 9.0 s | 1.03 | slowed |
| GQ and AP | 49.2 MB | 6.1 MB | 9.5 MB | 388 | not measured | 0 | none |

Our budget is 170 KB of JavaScript on first load and main content within 2.5 s on throttled 4G. On these figures only Tracing Art is clearly inside it, with Lando Norris close on JavaScript. Fourteen of fifteen award winners would fail Kirthi's `verify`. The craft standard comes from these sites; the delivery standard cannot.

Other counts across the 15 studied:
- 13 use Lenis for smooth scrolling and 10 use three.js. GSAP was detected on 2; Awwwards' own tags list it on more.
- 5 capture or remove native scroll, 2 slow it, 8 leave it natural.
- Of the 10 menus that could be identified, 7 open from a real `button` and 3 from a link (ERA, Montfort, Immersive Garden). Only 2 open a real dialog (Renaissance Edition, Walton).
- 4 honour `prefers-reduced-motion` in their CSS (Floema, GQ and AP, Montfort, Terminal).
- 8 show a loading screen before any content.
- 3 put a cookie notice over the lower third or more of the phone screen.

## The ten principles taken

1. **One idea per screen.** Lando Norris is a face. Montfort is a mountain. Floema is a sentence. Each first screen holds a single thing and gives it the whole phone. Kirthi's first screen holds one real photograph or one real film, and the name.
2. **Evidence is the design.** Tracing Art makes the collection and its provenance the interface, with captions that carry facts. Kirthi's equivalent is the certificate, the grading data, the drawing and the hands. They are shown as primary content, at size, with exact captions.
3. **Drawing before object.** Belgrade Arbor opens on the architect's pencil drawing and lets the building arrive after it. For a bespoke house the sketch-to-piece sequence is the natural story, and it uses real material the workshop already has.
4. **Colour and tone as chapters.** ERA Residence changes the ground colour as the subject changes. A small set of tonal grounds, changed on purpose between sections, gives rhythm without ornament.
5. **A menu that is a contents page.** Walton and the Renaissance Edition number their sections and say in a line what each holds. The menu is short, plainly named, a real dialog, and its actions sit at the bottom within thumb reach (Lama Lama, Terminal).
6. **Two type families doing distinct jobs.** A serif that can be read at length and set large, and a sans or mono for labels, data and interface. Sentence case. Body text at 16 px or more on phones; the sites that go to 10 px are hard to read.
7. **Captions carry weight.** Place and year under Lando Norris's photographs, title and credit under Getty's paintings, name and year under each helmet. Every Kirthi image gets a caption that states something true: piece, stone, weight, year, photographer.
8. **Loading says something, briefly, or does not exist.** "Until it becomes whole" and a hand-drawn envelope are better than a spinner. Better still is Tracing Art and Floema: the first content is simply there. Kirthi has no loading screen; the hero paints with the HTML, and motion begins after.
9. **Native scroll, enhanced.** The sites that felt best to move through left scroll speed alone and let things happen in response to it. Pinned sequences and reveals are driven by the scroll position, never by taking it over.
10. **The grid for objects is strict; the page around it is free.** The helmet archive is an exact two-column grid with a label under each object. Listing pages for pieces are calm and regular so the photography does the work; expression belongs to the story pages.

## Patterns rejected

1. **Loading screens and percentage counters.** Eight of fifteen have one. Two winners never got past theirs in this study. A visitor on mobile data in Kerala will not wait.
2. **Entry gates.** "Enter", "Begin", "Click anywhere to enable sound". Each is a wall in front of the content and in front of every crawler.
3. **Captured or slowed scroll.** Seven of fifteen. The brief forbids it and it makes long pages tiring.
4. **Canvas-only content.** Messenger and The Extraordinary Lab have nothing to read without JavaScript. Every word on Kirthi's site is in the HTML.
5. **"Browser not supported."** Santioni Spirits showed nothing else. The site works everywhere and gets better where the browser allows.
6. **Ten-pixel uppercase body text.** ERA, Son Daven, Terminal labels. It photographs well and reads badly.
7. **Three or more type families.** ERA's script-over-serif is charming once and is exactly the "script or high-contrast fashion serif" the brief rules out.
8. **Autoplaying video by the tens of megabytes.** ERA ships 37 MB of film. Film on Kirthi's site is short, muted, phone-sized, loaded when reached, and has a still poster.
9. **Menus that are not real dialogs.** Eight of the ten identified. Kirthi's current site has the same fault, and its menu control is not even a button.
10. **Sound.** Three sites ask for it. No.
11. **Cookie walls over the content.** Floema's consent dialog hid the entire site. Analytics on Kirthi's site is chosen so that no consent wall is needed, or the notice is a single quiet line.
12. **Decoration that outweighs the subject.** Immersive Garden's relief is beautiful and costs 23 MB. Kirthi's ornament budget is spent on the photographs.

## What this means for the three directions

All three directions at Gate 1 will share the principles above and differ on one named axis each. Proposed axes, to be confirmed when the prototypes are built:

- **A. The archive.** Led by principle 2. The site behaves like a museum collection: evidence first, captions exact, a quiet index, a time marker on Heritage.
- **B. The atelier.** Led by principle 3. The site follows the making: drawing, stone, setting, finished piece, with scroll-driven sequences as the main device.
- **C. The plate.** Led by principles 1 and 4. The site behaves like a printed monograph: one large photograph per screen on changing tonal grounds, generous type, very little interface.

None of the three can show a real photograph until the owner supplies some. Until then they use flat tonal blocks at the intended proportions, and that will make all three look barer than they will be.
