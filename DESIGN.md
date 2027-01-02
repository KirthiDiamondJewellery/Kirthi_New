---
name: Kirthi Diamond Jewellery
description: Jewellery laid out on flat grey-blue card, with the facts beside it.
colors:
  card: "#b5c2c7"
  card-2: "#a5b3b9"
  paper: "#e4eaec"
  paper-2: "#d3dcdf"
  plate: "#18222a"
  plate-picture: "#26333c"
  ink: "#16202a"
  mute: "#3b4850"
  gold-text: "#5b4012"
  line: "#7d6128"
  ink-on-plate: "#edf1f2"
  mute-on-plate: "#a7b4ba"
  gold-on-plate: "#d9b06a"
  ink-on-paper: "#1b262d"
  mute-on-paper: "#46555d"
  gold-on-paper: "#73501f"
  button-text: "#eef2f3"
  button-light: "#f1efe7"
  field: "#f4f7f8"
  field-edge: "#5a676f"
  error: "#7a1f12"
  error-on-plate: "#f3b3a4"
  error-edge: "#9c2f20"
typography:
  display:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "46px"
    fontWeight: 400
    lineHeight: 1.02
    letterSpacing: "-0.012em"
  headline:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "31px"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "-0.012em"
  section:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "27px"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "-0.012em"
  title:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.55
  price:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "30px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-0.01em"
  label:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.005em"
rounded:
  none: "0"
  field: "4px"
  sheet: "18px"
  button: "999px"
spacing:
  gutter: "22px"
  section: "44px"
  section-wide: "72px"
  touch-min: "44px"
  control-height: "50px"
components:
  button-main:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.button-text}"
    rounded: "{rounded.button}"
    height: "50px"
    padding: "0 20px"
  button-main-on-plate:
    backgroundColor: "{colors.button-light}"
    textColor: "{colors.plate}"
    rounded: "{rounded.button}"
  button-second:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
  header:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink-on-plate}"
    height: "58px"
  sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-on-paper}"
    rounded: "{rounded.sheet}"
  field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    height: "50px"
    padding: "12px 14px"
---

# Design System: Kirthi Diamond Jewellery

This paper describes how the site looks today and the rules it follows, so that every change keeps to them. Read from the code on 25 and 26 December 2026.

The stylesheet `src/app/(frontend)/styles.css` is the source. Where this paper differs from it, visitors see the stylesheet, and this paper needs correcting.

- **The owner** needs only four parts: [Overview](#overview), [Writing voice](#writing-voice), [What the owner does not want](#what-the-owner-does-not-want) and [Not decided](#not-decided).
- **Whoever changes the design** reads all of it and starts with [How to change something](#how-to-change-something).

Version read: the code as it stood on the morning of 26 December 2026. Rules of the stylesheet are named by their selector, the part of a rule that says what it is for, such as `.btn`, because line numbers move. Sizes are in pixels. A wide screen is one of 900 pixels or more; "Wide" in quotation marks is a setting of a block. "Reading pages" are journal articles and policies.

## Overview

**The idea.** The site looks like the table a jewellery designer works at: flat grey-blue card of the kind diamonds are painted on, a dark plate for headings and close looking, pale paper for reading. What lies on it is real: the house's own photographs, drawings, certificates, and prices with their parts. It is made for a phone held in one hand, it speaks plainly, and the next step, a consultation, is always in reach of the thumb.

The owner chose this look on 2 December 2026. The grey-blue card came the same day, after a review they had asked for (`docs/decisions.md`, lines 47 and 48).

**What holds everywhere**

- Flat. No gradients, no frosted glass, no boxed cards. Space and a thin line divide.
- Two typefaces: Newsreader, a book serif, for headings, and Instrument Sans for everything else.
- Pictures are plain rectangles. Buttons have round ends.
- One accent, gold: a thin line, a small mark, a small number.
- What is missing is left out and the page closes up. No gaps, no stand-ins.

### How to change something

For whoever looks after the site:

1. Find the rule that is in force. The stylesheet was written in layers, and a later rule replaces an earlier one, so search from the bottom up. Only the very last rules, under `@media print`, are for paper alone. The colours of all three grounds stand together under "By hand": the card in `:root`, the paper in the rule that begins with `html:has(main [data-ground="stone"])`, the plate in the rule that begins with `[data-kind="home"], .page-head`. Whatever lies on a ground takes its colours from there.
2. Change that rule. Do not add another layer below it. The rules that nothing used were taken out on 25 December 2026. Whoever takes a part off the site takes its rules out too.
3. Five places cannot read the stylesheet and have its colours written into them, in files under `src/app/`: the browser bar (`(frontend)/layout.tsx`, `manifest.ts`), the icons (two more of them lie in `public/`), the sharing picture (`(frontend)/share.png/route.tsx`), the admin (`(payload)/custom.scss`) and the page for a total failure (`global-error.tsx`). `tests/unit/colours.spec.ts` compares their grounds with the stylesheet, except that of the sharing picture.
4. Run `pnpm verify` (`README.md` says what it needs). It opens the pages at six widths from 360 to 1440, measures touch targets, looks for words cut off, measures how clearly buttons, fields and the ring of the keyboard stand out, and compares sixteen views with the pictures in `tests/visual/`. The home page, the menu and the enquiry sheet are not among the sixteen: look at those yourself. A view that has changed, or has no picture there yet, is reported as a fault, and its look of today is put into `verify-report/screens/`. If that is right, `UPDATE_BASELINES=1 pnpm verify` takes all sixteen pictures again.
5. Correct this paper. A decision by the owner also goes into `docs/decisions.md`.

## Colors

Three grounds, one family of greys and one gold. There is no dark version: the site looks the same whatever the visitor's device is set to.

| Ground | Value | Where |
|---|---|---|
| `card` | `#b5c2c7` | Every page except reading pages |
| `plate` | `#18222a` | Header, menu, picture viewer, "Skip to content", the head of the home page, lists, house pages, Contact and boutique pages, blocks set to "Deep", the main button |
| `paper` | `#e4eaec` | Reading pages, the enquiry sheet, blocks set to "Stone" |
| `card-2`, `plate-picture`, `paper-2` | `#a5b3b9`, `#26333c`, `#d3dcdf` | Behind a picture until it has loaded, on card, plate and paper. The stylesheet calls it `behind` on every ground |

The same names carry other values on each ground:

| Name and use | Card | Plate | Paper |
|---|---|---|---|
| `ink`: text, headings | `#16202a` | `#edf1f2` | `#1b262d` |
| `mute`: second line, captions, labels | `#3b4850` | `#a7b4ba` | `#46555d` |
| `gold-text`: numbers of steps, raised numbers in a text, the small line above the title of the enquiry sheet | `#5b4012` | `#d9b06a` | `#73501f` |
| `rule`: thin dividing line | ink at 24% | ink at 20% | ink at 18% |
| `focus`: ring round what the keyboard has reached | `#18222a` | `#d9b06a` | `#18222a` |
| `line`: thin gold line beside the direct answer and a quotation in a text, under the links at the foot of the page, the e-mail address of a boutique and the collection named above a piece, under a name when the mouse is on it; the plus of a folded answer; the ring round the field one is writing in | `#7d6128` | `#d9b06a` | `#7d6128` |
| `wrong`: what is said about an error | `#7a1f12` | `#f3b3a4` | `#7a1f12` |

A field is the same on every ground: `field` with letters in the `ink` of the card and an edge of `#5a676f`. With an error the edge is `#9c2f20` and twice as thick.

Other golds: `#c9a55f` for the scroll thread and the line on the sharing picture; `#e2bd7c` in the menu (current entry, entry under the mouse, the short line before "Home") and for the preview bar that staff see; `#e6b863` for "Home" in the menu when it is current; `#bf934c`, on wide screens, for the line above a boutique and above the way home when the mouse is on them.

**The light golds belong on the plate.** On card, `#d9b06a` reaches a contrast of 1.1 and cannot be read. Gold text on card or paper is always `gold-text`.

### Contrast pairs in use

The accessibility standard WCAG 2.2 asks for 4.5 to 1 for text and 3 to 1 for large text ([text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)), and for 3 to 1 for the parts of a control one has to see ([controls](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html); both read 25 December 2026).

| Pair | Card | Plate | Paper |
|---|---|---|---|
| `ink` | 9.0 | 14.2 | 12.7 |
| `mute` | 5.2 | 7.6 | 6.4 |
| `gold-text` | 5.3 | 8.0 | 6.0 |
| `wrong`, the error text | 5.7 | 9.1 | 8.5 |
| `line` | 3.2 | 8.0 | 4.8 |
| `focus`, the ring of the keyboard | 8.8 | 8.0 | 13.3 |
| Main button against its ground | 8.8 | 14.0 | 13.3 |
| Words of the main button; the same under a mouse | 14.3; 10.2 | 14.0; 12.8 | 14.3; 10.2 |
| Edge of a field; the same with an error | 3.2; 4.0 | 2.8; 2.2 | 4.8; 6.1 |
| Text in a field | 15.3 | 15.3 | 15.3 |

- `mute` on card has little to spare. Do not make it lighter or half transparent.
- `rule` reaches only 1.4 to 1.8. It divides; it never carries a meaning.
- On the plate a field is told by its own light ground (15.0), not by its edge. Against the field itself the edge has 5.4, with an error 6.9.
- The border of the second button reaches 2.0 on card, 3.4 on the plate and 2.1 on paper. The standard asks for no more, because the words show that it is a button.

## Typography

- **Newsreader**, one weight (400) and its italic: headings, menu entries, the direct answer, quotes, prices, step numbers, the years of a timeline.
- **Instrument Sans**, weights 400 to 700: everything else.

Both are free under the SIL Open Font License and are served from the site itself (`src/fonts/`, set in `src/app/(frontend)/layout.tsx`). The files hold Latin letters only. Those of Newsreader have the rupee sign too, except the one that ends in `.woff`, which is there for the sharing picture. A third family is not allowed (build brief, section 6).

Size and line height. "36 to 50" means that it grows with the screen.

| Role | Phone | Wide |
|---|---|---|
| **In Newsreader** | | |
| Page title | 46/1.02; below 384 wide 12% of the width, so that a long word stays whole | 64 to 100/0.98; on reading pages 48 to 72; the name of a piece 44 to 68 |
| Headline of an "Image and text" block, title of the enquiry sheet | 31/1.08 | 36 to 50 |
| Headline of a "Hero" block | 36 to 54/1.08 | 54 to 72 |
| Section heading, with a count beside it where useful; a headline typed into a text | 27/1.12 | 27 to 32 |
| Heading of an empty state, and of the invitation at the end of a page | 28/1.08 | the same |
| Part of the house, on the home page | 27/1.1 | the same |
| Title of the first article | 26/1.08 | 46/1.04 |
| Title of a bridal story | 24/1.3 | the first one 44 |
| Menu entry, the current one in italic | 38/1.04 | 46 to 70 |
| Direct answer at the top of an article or a policy | 23/1.36 | 28 |
| Quote, italic | 28/1.15 | 44 |
| Price | 30/1.1 | the same |
| Step number, with a full stop | 19/1.3 | the same |
| Year in a timeline; words in place of a year are about half as large | 64/0.86 | 64 to 104, in an article at most 72 |
| Line back to the home page | 22/1.15 | the same |
| **In Instrument Sans** | | |
| Small heading, weight 600; inside a text as large as the text | 17/1.3 | the same |
| Name of a piece in a list, weight 500 | 16/1.3 | the same |
| Text | 17/1.55 | 18/1.55 |
| Text of articles and policies | 18.5/1.62 | 20.5/1.62 |
| Line under the title in a page head, in `mute` | 17/1.55 | 21/1.4; on the home page 18; in an article 19 at every width |
| Short text of a piece, idea of a collection, brief of a commission and how long it took, text of a "Hero" block and of the pages for a fault or a wrong address, in `mute` | 19.5/1.45 | the same |
| Answers and steps, in `mute`; value of a fact; comparison table | 16/1.55; 15.5/1.3; 15/1.35 | the same; the comparison table 16.5 |
| Small facts and notes | 14.5/1.55 | the same |
| Caption | 14/1.55 | the same |
| Label, weight 500, never in capitals | 13.5/1.4 | the same |
| Button, weight 500; a small control without a border | 15.5/1.2; 15/1.4 | the same |
| Field; the label above it | 17/1.3; 14 | the same |

### Numerals, the rupee sign and other letters

- **Prices** are written by `inr()` in `src/lib/pricing.ts`: ₹3,50,000, with Indian grouping and no paise.
- **The rupee sign** of a large price is Newsreader's own, as wide as its figures. The family keeps it in a second file, "latin-ext", and it was put into the files of the site from there. Instrument Sans has none in either of its files, so in running text and in the price breakdown the visitor's device draws the sign in another typeface. (Files checked at Fontsource: [Newsreader](https://fontsource.org/fonts/newsreader), [Instrument Sans](https://fontsource.org/fonts/instrument-sans); read 25 December 2026.)
- **Figures in columns.** In upright Newsreader all figures have the same width. In Instrument Sans they do not, so a column of figures needs `font-variant-numeric: tabular-nums`. The price breakdown has it.
- **Fractions.** Instrument Sans has no ½, ¼ or ¾. Write 0.5.
- **Also missing** from both typefaces: the arrows ← and →, Malayalam, and letters such as ā and ṇ. The device draws these too. A title or a quotation in Malayalam on the page of a bridal story or a commission gets more height between its lines (1.35).
- **Units** are written 18kt, 1.01 ct, 4.2 g.
- **A number stays on one line with what belongs to it**: a telephone number, opening hours, a weight or a length of time, a day and its month, a town and its PIN code. `tie()` in `src/lib/text.ts` sees to it, wherever a text of the house is drawn. At most 16 letters are held together in a text and 14 in a title. A longer range breaks at its "to", never within a number. The comparison table is the exception: its narrow columns need every place where a line may break.

## Layout

Designed at 390 wide, then rearranged once, at 900. Only lists of bridal stories, and the entry that leads to the next story or commission, are rearranged earlier, at 600. Below 300, on a phone that shows everything at twice its size, the two lines beside "Menu" go, and the words of the picture viewer get a row of their own.

**A window at most 420 high** is a phone on its side, or a page enlarged to four times its size. There no bar stays at an edge: header and dock go with the page. From 600 wide on, such a phone also has the buttons in the header instead of the dock, the menu in two columns, photographs, galleries and comparisons no higher than the window, and a piece beside its name and price.

| | Phone | Wide |
|---|---|---|
| Side margin | 22, more beside the camera when a phone lies on its side | 6% of the width; from about 1,545 on, what the content leaves free |
| Content, at most | the screen | 1360 |
| Reading pages | one column | one column of 720 |
| Section | one column | heading at the left, content at the right; between them 5% of the width, at most 96 |
| Space above and below a section | 44 | 72 |
| Space above and below the title in a page head | 18 and 26 | 48 and 36 |
| Space between pictures side by side | 12 | 24, in the list of pieces 32, of bridal stories 28 |

- Pieces, articles, boutiques, collections, stories and commissions have fixed templates. They take away the space above a section, so the gap between two sections is 44, or 72 on wide screens. Between two blocks both spaces count: 88, or 144. On the page of a story or a commission blocks keep the single gap. In an article they follow each other at 32, because a table or a picture belongs to the words around it.
- What comes first beneath a dark head keeps the whole space. An empty list and a "Call to action" block lose the thin line above them there.
- On wide screens a section's heading stays in sight, under a thin line in `ink`, while its content scrolls. A section without a heading leaves the left column empty, and so does the title of a collection, a story or a commission. On reading pages, and where pictures go across the page, the heading stands above them and moves with the page.
- On wide screens the pictures of a piece stay at the left while its name, price, buttons and description scroll at the right. Its facts follow beneath both.
- Whatever stands by itself is no higher than the window, so that one sees it whole: a photograph at most 86% of it, a film, a gallery to swipe and the comparison slider at most 84%. On a low window it is made narrower for that, never cut. For a photograph this ends when the block is set to "Wide" or "Full bleed": an upright one is then higher than the window.
- The pictures of a piece fill their column. On a low window they go beneath the header by as much as is needed, so that "Previous" and "Next" stay in sight while the words scroll.
- Header and dock stand in the flow of the page and stay at its edges, except in a low window (above). So they have the room they need however large the letters are, and cover nothing at the end of a page. What the keyboard reaches stops clear of both.
- The ring round what the keyboard has reached is for the keyboard. After a tap or a click no button wears it; a field shows by its own edge that somebody writes in it.
- Whatever a finger touches is at least 44 high (build brief, section 6; the standard asks for [24 by 24](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), read 25 December 2026). Links inside a running text are left out, as the standard allows. Buttons and fields are 50.
- A block with nothing in it is not drawn. Its neighbours close up.
- **On paper** a page is dark on white. The header stands once, at the head of the first sheet. Menu, dock and way home are left out, all pictures of a piece are printed, and folded answers lie open. A photograph takes a good third of a sheet, so that the words about it stand on the same one. Films are left out.

## Elevation & Depth

Flat. Depth comes from the ground a thing lies on, not from shadows, blur or gradients. Behind the enquiry sheet the page is veiled with `rgba(27, 38, 45, 0.55)`. There is one shadow on the site, `0 1px 6px rgba(0, 0, 0, 0.3)`, under the handle of the comparison slider, which lies on a photograph.

## Shapes

- **Square**: pictures, blocks, header, dock.
- **Round ends** (999): buttons.
- **Slightly rounded** (4): fields, the error box, "Skip to content".
- **Rounded at the top** (18): the enquiry sheet on phones. On wide screens it is square.
- **Round**: an author's portrait (72) and the handle of the comparison slider (34). Nothing else.
- Dividing lines are 1 thick, the scroll thread and the line of the comparison slider 2.

## Components

### Logo

`public/logo.png`, 507 by 640, taken from the vector file `docs/brand/KIRTHI_Logo.ai` without redrawing. It lies directly on the ground, without a box, an outline or a shadow: 38 high in the header (44 on wide screens), 120 at the foot of the page. The icons for browser and phone (`src/app/`, `public/`) show it on `plate`. A logo chosen in the admin (Site settings, "Logo") takes its place everywhere but in those icons. It keeps its shape and the same heights. A wide one is at most 180 wide in the header, or 30% of a phone, so that the name has room beside it.

### Buttons

| | On card or paper | On the plate |
|---|---|---|
| Main | `button-text` on `plate` | `plate` on `button-light` |
| Second | `ink`, border of ink at 35% | `#edf1f2`, border of the same at 40% |
| Under a mouse | second fills with `plate`; main turns `#2c3b45`; the words in `button-text` | second fills with `button-light`; main turns `#dfe6e8`; the words in `plate` |

- 50 high (46 in the header), 20 at the sides, flat. The WhatsApp and call buttons of the enquiry sheet have 8 at the sides and letters of 14. Longer words take two lines, centred, and the button grows with them. While pressed, a button shrinks to 97%.
- One main button in a group, and on a phone one at a time: the ones in the dock step back while the page's own button for a request is in sight. Its words say what happens: "Request a consultation", "Send request", "Try again".
- Where one can call both boutiques, the two buttons stand side by side and each names its place, such as "Call Kochi".
- Small controls are words without a border, at least 44 high: "Menu" with two short lines beside it, "Close", "Previous", "Next", "Pause the film".

### Header and menu

- **Header**: a solid bar on the plate, 58 high, 72 on wide screens, higher when the letters are set larger. Logo and name at the left, "Menu" at the right, on wide screens with the buttons of the dock beside it. Nothing else goes into it.
- **Notice**: one line above the header, for what visitors have to know now (Announcements). Letters of 13.5 on `#26333c`, a shade lighter than the plate, at least 44 high. It goes with the page, never moves, and only one is shown. With a link the whole line is the link. At most 90 characters, which are two lines at 320. On paper it is left out.
- **Scroll thread**: a gold line at the top edge that shows how far down the page one is.
- **Menu**: the whole screen, on the plate. "Home" first, then the parts of the house in large serif, each with an optional line of explanation, then the main button and the call buttons. "Close" stands where "Menu" stood. Two columns on wide screens. An entry can have links of its own beneath it, in the sans at 16, each 44 high and all in sight: nothing folds. An entry can also have a picture, 4 to 5, which stands at the right of a wide screen while the mouse or the keyboard is on that entry. A menu that is longer than the screen scrolls between its head and its buttons. Only pages that are published appear. Without JavaScript the same links stand in the page. It ends with a narrow strip in its own colour that stays at the lower edge: from it an iPhone takes the colour beneath its own bar, which would otherwise stay as pale as the page.

### Dock

The bar with the main button. On phones it lies along the bottom edge on the page's own ground, with a thin line above. On wide screens it moves into the header. On the page of a piece it holds two buttons, "Enquire" and "Consultation". The words "Request a consultation" are edited in the admin, under Navigation; words of the house's own then stand in place of "Consultation" too. Contact shows the form itself, so neither the dock nor its buttons in the header appear there, and the button in the menu leads to it.

### Enquiry sheet

- **Phone**: rises from below to at most 88% of the screen. It follows the finger and closes when pulled down by more than 35% of its height, or with a quick flick. Its grip stays at the upper edge while the form is pushed up beneath it. Between the form and the keyboard of an iPhone the page goes on in the colour of the sheet, so that no words of it show there. When the sheet closes, the page stands where it stood.
- **Wide**: a panel of 520 at the right, over the full height, with the word "Close" at its top right.
- The form comes first, then WhatsApp and call buttons. After sending, "Your request has reached us." takes the place of the form.

### Pictures one can touch

- **Gallery**: one picture at a time, swiped, with "1 of 3" and "Swipe. Tap to enlarge" below it. Where there is a mouse, two buttons, "Previous" and "Next", take the place of those words. A "Gallery" block can also show its pictures beside each other ("Grid": 2 columns, 3 on wide screens) or "One beneath the other".
- **Viewer**: the whole screen, on the plate, from 100 to 400%. Its picture comes in a finer quality than the ones on the page, so that a stone can be looked at closely; it is fetched only now. It shows the picture whole, with its caption, or without one its description, its credit and "2 of 5". Pinch, double tap, wheel and drag; on a keyboard the arrows, + and −, and 0. "Previous" and "Next" lead through the pictures of the gallery, or else of the page; at 100% a swipe and the arrows do so too. The word "Close" stands at the top right. The line with the caption stays at the lower edge on a ground of its own, for the same reason as the strip of the menu.
- **Comparison**: a drawing over the finished piece, with a handle to slide between them. Beneath each end stands what that side shows: "Sketch" and "Finished piece", or in a block the words staff give, and without them "Before" and "After". It also works from the keyboard.

### Lists

| List | Phone | Wide |
|---|---|---|
| Pieces (tiles) | 2 columns, read in rows | 3 columns, the same |
| Collections | swiped, each 72% of the width, up to the right edge of the screen | as many side by side as have room, each at least 200 wide, the others in rows beneath; one alone takes half the width |
| Articles | first one large, then picture at the left (96 wide) | first one across both columns, then 2 columns, picture 160 wide |
| Bridal stories | one column; from 600 on 2 columns, the first story across both | the same |
| Commissions, chosen for a page | swiped like collections | 3 columns |
| People | 2 columns, or one when a biography is shown | 4 columns, or 3 when a biography is shown; fewer as long as each would have less than 150 |
| Dates of a timeline | one column | 3 columns; two or four dates in 2 |
| Parts of the house, on the home page | one column, no pictures | the same |
| Boutiques | one column, no pictures | 2 columns; name, address, hours, number and buttons each stand level with those beside them |

An entry shows its name and one quiet line; the first article also its summary. An entry without a picture stands under a thin line. The Boutique shows 24 pieces on a page and the Journal 12 articles, with "Previous page", "Page 2 of 3" and "Next page".

### Tables

- **Facts of a piece**: 2 columns, 4 on wide screens. Each fact is a small label with its value below and a thin line above.
- **Stones**: name at the left, weight at the right, details below.
- **Price breakdown**: gold, diamonds, coloured stones, labour, GST and total, with the figures at the right, at most 420 wide.
- **Comparison table**, a block for articles and other pages: headings at weight 600, first column in `mute`. It lies in a frame. Where it is wider than its place one pushes it sideways, on a phone from edge to edge of the screen.
- Lines between rows only. No stripes, no vertical lines.

### Forms

- One column, at most 520 wide. The label stands above the field, never inside it.
- Few questions: name, phone or WhatsApp, boutique, and an optional message.
- The field in use gets a dark border and a gold ring.
- An error is one plain sentence, such as "Please give your name." It stands at its field, which has a thicker edge, and goes as soon as one writes in that field again. The first wrong field takes the focus. What concerns the whole request, such as a lost connection, stands beneath the button. Without JavaScript one line above the form says it, or points to the wrong fields.
- While a request is on its way the button says "Sending", and the fields take nothing: what somebody added then would not go with it.

### Empty states and faults

- An empty list says so in a heading and a sentence, with the button for a consultation and one to Contact. The Boutique: "Nothing is listed here yet." The Journal: "No article is listed yet." It gives no reason and no date, because the site knows neither. The house can write its own words in the admin, under Pages, in the entry with the address `shop` or `journal`, "While nothing is listed". A collection says "No piece of this collection is listed today." and has the button "Ask about this collection".
- Everything else that is empty is not there at all.
- A page that does not exist, or a fault, says what happened, does not blame the visitor and offers ways on: the home page, the Boutique, the Journal, or the telephone numbers.

### Blocks

Staff build pages from 31 kinds of blocks, which the admin calls sections. Each has a width, an alignment, a background ("Same as the page", "Deep", "Stone"), a caption, a credit and a switch to hide it. A block uses the parts above and brings no look of its own.

- **Width.** At "Text width" a block stands in the column of the words. On a wide screen "Wide" gives pictures, films and tables the whole width, from one side margin to the other. "Full bleed" takes pictures and films to both edges of the window, on a phone too. A film that is narrower than the window when it is shown whole stands on a dark ground there. Running text keeps its column on reading pages and at "Full bleed". At "Wide" it runs across the whole page elsewhere, so long text stays at "Text width". A swiped gallery and a comparison slider set to either are at most 84% of the window high, so on a wide screen an upright photograph loses about half of its height there. In a text that holds a photograph the setting counts for the photograph: the words keep their column, and the name of the picture stands at the margin when the picture reaches the edge.
- **Alignment.** Buttons, telephone numbers, the numbers and marks of a list, the line of a quotation, sentences and a photograph by itself go with the words, to the middle or to the end. The number of a step then stands above its words. The names beneath pictures and of fields keep their place. Lists, tables and the form keep their width.
- **How large a photograph is fetched.** As large as it is shown, and no larger. `drawn()` in `src/components/Media.tsx` knows the three rooms of a wide screen (the window, the page between its margins, the column beside the headings), and every place that draws a photograph says which share of which room it has. `Media` adds what the frame cuts off at the sides, and `asLargeAsShown` in `scripts/verify/look.ts` measures it on a phone, a tablet and three wide screens.
- **Many questions.** When the blocks of a page hold more than eight questions together, the answers are folded: each question with a plus at the right, the first of each group open.

### Foot of the page

A line back to the home page ("Back to the home page", edited under Navigation), left out where the page offers a button home and on the home page itself. Then both addresses with their numbers, the links, the logo and the name. On a wide screen the address and the number of one boutique stand level with those of the other.

### What the pages for bridal stories and commissions bring

They have been part of the site since 25 December 2026 and use the parts above. This came with them:

- **Photographs in rows**, each one whole, in the order the house gave them. A wide one, from 7 by 5 on, goes across the page; where three or more wide ones follow each other, one across and two side by side take turns. Upright and square ones stand in pairs, and after two pairs one stands alone, at most 700 high and never higher than 84% of the window.
- **"From sketch to piece"** on a commission: the comparison slider when drawing and photograph have nearly the same shape, otherwise the two side by side.
- **"The making"**: numbered steps with their pictures, in 2 columns on wide screens.
- **The way on**: the next story or commission, its picture small on wide screens, then an invitation with a button. Its words stand under Navigation, "How a page ends". The page of a boutique ends with such an invitation too.
- **Four kinds of blocks** came with them and can stand on every page but the policies, which have no blocks: "People", "Timeline", "Craft techniques" and "Selection of commissions".

## Motion

Short, and only where it explains something. Nothing fades in while one scrolls, and nothing moves from one page to the next. Silent loops of film are the only thing that plays by itself. They run only while they are in sight, and a button beneath each of them stops it.

| What | Time |
|---|---|
| Enquiry sheet opens, closes | 0.42 s, 0.28 s |
| Menu opens, closes | 0.22 s, 0.16 s; its entries follow within 0.4 s, rising by 8 |
| Viewer opens | 0.2 s |
| Zoom by double tap or key | 0.22 s |
| Colour of a button; a picture under the mouse (6% brighter, its name underlined) | 0.15 s |
| Button pressed | 0.12 s |
| Dock steps back, returns | 0.15 s |

- Effects under the pointer exist only where there is a mouse, and change a colour or a line, never a size or a place.
- **From page to page.** The next page is simply there: it is fetched while its link is in view, so a tap does not wait for the line. The menu by which it was chosen stays until then, at most a second, so that the old page is not seen once more. The keyboard and a screen reader go on at the heading of the new page, and on the way back at the link that led away. A page one comes back to stands where it was left, also when the phone had to fetch it again. What was opened after a link was tapped, such as the enquiry sheet, stays open when the page comes. Somebody who taps everything twice does not press what the first tap has only just brought under the finger.
- **A page that is slow to come.** The link keeps the look it has under the finger. After a second one line stands above the dock, or at the lower edge of a wide screen: "One moment." After ten it says "This is taking longer than it should." and has a link, "Open the page", that loads the page in full. The three wordings are boxes under Navigation. Nothing turns, and no bar pretends to know how far it has come. All of it goes when the page is there, on the way back, and when another link is tapped.
- **A story told while scrolling** (the section "Scroll sequence"). Some things are best understood while one picture turns into the next: one ring in five stages, one table on which one thing after another is laid. Where the photographs have one shape, the picture keeps its place and the words go by. Every step has a thin line, and on its way over the picture that line uncovers the next one, as far as the page has been moved and no further. Scroll back, and it is covered again. The words of a step come as its picture comes, then both stand still together for about a third of a window, and then they make room for the next ones. So there are words to read at every moment of the way. Nothing in it moves by itself, and the speed of scrolling stays the reader's own. On a phone the picture stands beneath the header and leaves 370 px of the window for the bars and the words, which is enough for about 55 of them. The line is seen on the picture only, and the words pass beneath the picture. More words run on beneath it and stand still once the last of them has come. On a wide screen the picture stands at the left, 56 to 44, with the words beside its middle, and the line goes across both. The last picture stays with its words as long as the others do, and leaves together with them. Steps that have no order, such as the parts of one piece, go without their numbers. Whoever asks for less motion gets the same steps as a plain list, each with its picture above its words or beside them. So do windows lower than 560 px, paper, older browsers, and photographs whose shapes differ by more than a thirtieth or that have a film among them.
- For visitors whose device asks for less motion, menu, sheet and viewer no longer move. Short fades of 0.15 s stay. A loop of film stands still until its button is pressed.
- All of it is plain CSS and two scripts without a library: `src/components/Behaviours.tsx`, and `src/components/Loop.tsx` for the loops of film. The story told while scrolling is CSS alone (`.steps`); a script only fetches its pictures before their turn, and takes whoever reaches one, or a link beneath the words, with the Tab key to its step.

**What the owner has asked for** (25 December 2026, `docs/decisions.md`, line 57): better motion graphics. Three versions are being built in the preview (`prototypes/directions/`), to be compared side by side. In all three the one necklace stays on one dark ground from page to page, and the part one touched is carried into the page it opens. **Nothing of this is decided, and the real site does not change until the owner has chosen.**

The build brief also names pages that lead into each other and galleries that follow the finger (section 6). The stories told while scrolling, which it names too, are there (above). Whatever is chosen has to stay within 170 KB of JavaScript for each page (section 8), which `pnpm verify` measures.

## Pictures

- **Only real ones**: professional photographs and films of the house's work, people and rooms. A picture extended with AI needs its real original, the tool, a note of what was done and the owner's approval. A piece, its stones and its colour are never changed.
- **Nothing instead of a stand-in**: a picture that is missing, incomplete or taken off the site leaves no trace on the page. The build brief had asked for a flat tint in its place; the owner's decision that nothing leaves a gap replaced that (`docs/decisions.md`, line 28).
- **Without decoration**: no frame, no rounding, no words on top, no filter. The sepia for The Heritage stays by the owner's decision (line 36); it belongs to the necklace and exists only in the preview.
- **Proportions**: a photograph keeps its own. It is cut only in a swiped gallery (4:5 on the page of a piece, in a block as high as the tallest picture), in the list of collections (5:4), in the list of articles (first 4:3, others square), in the comparison slider (square, on a commission in the shape of the finished piece), as a certificate (3:4), and as a portrait (4:5, round for an author). It is then cut around the point that staff set in the media library. A film always stands whole: in the proportions of its still picture, at 16:9 without one, and in a swiped gallery inside the shape of the pictures.
- **Before it goes live** it needs a description for people who cannot see it, its source and its date.
- **Loading**: a small blurred version first, then the size the screen needs (640, 828, 1200, 1440 or 1920 wide) as AVIF or WebP. Most phones ask for the one of 1200, the largest of them for 1440. The first picture of a page is fetched before the others. In rows of photographs only the plain tint stands there first, because a page can hold very many of them.
- **Film** never plays with sound by itself. A full film has controls and a still picture of its own. A short loop plays silently and has one button beneath it, "Pause the film" or "Play the film". What is said in a film stands on it as captions, when the media library has the words. A house page, the Boutique, the Journal and Contact can show one film large beneath the head: "Main film", under Pages.

## Writing voice

Quiet, exact and unhurried.

- Plain statements. Say what a thing is and what happens next.
- No superlatives, no exclamation marks.
- "Consultation" or "bespoke consultation". Four words and phrases are banned. The list is in the admin under Settings, Banned vocabulary; a text that holds one of them cannot be published.
- For the headline of the home page the owner wanted a more playful voice. They settled on "Celebrated craftsmanship."
- Names: The Boutique, The Journal, The Maison, The Heritage, Our Methodology, Kirthi Brides, Custom Jewellery. "Pieces", not products. "Calicut", as the owner writes it.
- British spelling: jewellery, colour, centre.
- Only what is true today. What is not known or not there yet is said to be so.
- No headings in capitals, no words strung together with dots.

## Do's and Don'ts

- **Do** design at 390 wide first, then at 1440.
- **Do** put text on one of the three grounds, in the colours of that ground.
- **Do** divide with space first, then with a thin line.
- **Do** give every list its empty state and every page its next step.
- **Do** make it work by touch, by keyboard and without JavaScript.
- **Don't** add a typeface, a shadow, a second accent colour or a new ground.
- **Don't** round a picture or square a button.
- **Don't** write words into the code that staff should be able to change.
- **Don't** repeat what the owner has turned down. The next part lists it.

## What the owner does not want

Every correction so far. A number is a line of `docs/decisions.md`. "Brief" is the owner's build brief with its section; it is not in the repository.

**The look**

- Nothing that looks machine-made: "too AI, not natural or made by a professional designer" (46). This took out gradients, frosted panels, boxed cards, code-style capitals and counters (47).
- No labels above blocks, no numbering of things that have no order, no words strung together with dots, no captions cut short (48).
- No sharp corners on buttons and controls (16).
- No stage or panel behind the piece. The colours come from the logo (15).
- Nothing copied from the house's present site, neither look nor layout (7; brief 6).
- Not a typical jeweller's website: no black and gold, no script or high-contrast fashion serifs with wide spacing, no sparkle, no banners that turn by themselves, no "shop by category" tiles, no offer banners, no strips of trust badges, no pop-ups, no glossy model shots (brief 6).
- No colour added without being asked (brief 10).

**The home page**

- No row of page links under the necklace. The parts of the piece are the way in (18).
- No visible labels on those parts. The page is there to be explored (26).
- Not the version built on the photograph of the diamond choker: it did not work well, and its parts were not carried into the page that opened (53).
- No face. Jewellery tells the story (54).
- Not several pieces side by side: it stays with the one necklace, taken apart (55).
- Nothing more in the header. "Home" in the menu and a line at the foot of each page are the other ways home (25).

**Motion**

- Nothing slow: leaving the necklace takes about 0.6 seconds, not 1.7 (49).
- No long gold swirl on every page change, no fading in while scrolling, no movement under the mouse everywhere (48).
- No show for whoever leaves the necklace with the keyboard: it goes straight to the page (49).
- Nothing that blocks reading, takes over the speed of scrolling or sparkles (brief 6).

**Pictures**

- Nothing made by AI from nothing, no stock photographs, no invented pieces, people or rooms, not even as a placeholder (brief 2).
- No stand-in photograph on the real site (13). Another house's design is for the preview only (56).
- No picture is taken over from the present site unless the owner confirms it (brief 2).
- None of their photographs in the public repository (51, 58).

**Words and facts**

- Not "From drawing to diamond": the house makes jewellery (20).
- Not "15+ years", but dealing in diamonds since 1975, formerly cutting them, and 20 years in jewellery (35).
- Not the working name "The Bench" for the design (36).
- None of the banned phrases (36; brief 2), no superlatives, no exclamation marks (brief 2).
- No invented facts, dates, numbers or reviews (brief 2 and 8).

**The shop**

- No sample pieces on the real site or in its admin. The Boutique starts empty and says so well (brief 2). Samples may stand in the preview (30).
- No gap where something is missing (28).
- Not one boutique's call button without the other's (17).

## Where the site departs from this today

For whoever looks after the site. What stood here before was repaired on 25 and 26 December 2026. Two points are left.

| What | Where |
|---|---|
| The logo file has kept a faint, ragged rest of the shadow it had in the vector file, at the right of the K's stem. It shows where the logo is large. A clean file is among the questions for the owner | `public/logo.png`, the icons |
| An "Embed" block with an address shows an empty frame, because nothing from another website is let into a page | `Blocks.tsx`, `next.config.ts` |

Boxes in the admin without effect, and words that staff cannot change, stand in `PRODUCT.md`.

## Not decided

All of these are the owner's to decide. They stand in `docs/questions.md` too, some with a recommendation. While the repository is public, that file is only a short note, and the full list lies outside it.

- **Motion**: which of the three versions, if any (57).
- **Colours**: whether the real site keeps the grey-blue card or takes the preview's teak, cream and gold (50).
- **Home page**: today it has a headline and a list. The necklace taken apart stays in the preview until there is a picture of one of the house's own, alone and face-on (55). The kind of picture wanted is a rendering on card, part finished and part drawn (56).
- **Wide screens**: the layout still waits for the owner's view (29).
- **"The details"**, the heading above the facts of a piece: whether it stays. It replaced a heading that used the dropped name.
- **Figma**: the brief (section 10) asks for a library of the design in Figma, a drawing program. Nobody needs it to run the site.
