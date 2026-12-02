---
name: Kirthi Diamond Jewellery
description: A bespoke diamond house, shown through the making of its pieces.
colors:
  ground: "#14181b"
  lift: "#1d2327"
  chalk: "#e9e6df"
  mute: "#9ba3a8"
  signal: "#e8643c"
  paper: "#eceae4"
  ink: "#15191c"
  ink-mute: "#5a6268"
  signal-on-paper: "#a93612"
  slate-1: "#232a2f"
  slate-2: "#2e373d"
  slate-3: "#3a454c"
  slate-4: "#4a565e"
  slate-5: "#5c6972"
typography:
  display:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "4.625rem"
    fontWeight: 500
    lineHeight: 0.9
    letterSpacing: "-0.05em"
  headline:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: "-0.028em"
  title:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "1.03125rem"
    fontWeight: 400
    lineHeight: 1.5
  reading:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.58
  label:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "0.78125rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.01em"
rounded:
  plate: "6px"
  card: "10px"
  control: "12px"
  dock: "18px"
  sheet: "20px"
spacing:
  gutter: "20px"
  section: "56px"
  control-height: "48px"
  touch-min: "44px"
components:
  button-primary:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ground}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.chalk}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 16px"
  dock:
    backgroundColor: "{colors.lift}"
    rounded: "{rounded.dock}"
    padding: "8px"
  sheet:
    backgroundColor: "{colors.lift}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.sheet}"
  input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.chalk}"
    rounded: "10px"
    height: "50px"
    padding: "12px 14px"
---

# Design System: Kirthi Diamond Jewellery

> **Superseded in part, 2026-12-02.** After the owner supplied the logo's Illustrator file and asked for the preview to be redone from it, the Atelier was redrawn. The colours, shapes and components below this note describe the earlier dark version and are out of date. The current source of truth is `prototypes/directions/src/b.html`. What changed:
>
> - **Ground:** the warm stone of the logo file's own artboard (`#dfdfd6`, lit to `#f2f2ea` at the centre), not graphite.
> - **Accent:** the ribbon's golds, sampled from the logo (`#97672c`, `#bf934c`, `#deaf5e`, `#e6b863`), used as a gradient for the primary action, the scroll thread and the ribbon line. Small gold text uses `#73501f` for contrast. The red-orange signal is gone.
> - **Secondary:** the diamond's ice blue-greys (`#deeef3`, `#b9ccd2`, `#99acb4`, `#60747d`) and a deep slate (`#1b262d`) for text, the menu and the panels that hold photographs.
> - **Shapes:** facets. An emerald-cut octagon holds the piece; media and cards have one cut corner; markers are small diamonds.
> - **The ribbon:** a gold line that draws itself around the stage, behind it at the top and in front at the foot, as the logo's ribbon wraps its diamond.
> - **Navigation:** one piece is the way into the house. Each of six parts of it transforms the same photograph and opens a page.
> - **Logo:** placed directly on the ground, extracted from the Illustrator file without redrawing (`prototypes/directions/assets/logo-from-ai.py`).
>
> This file will be rewritten in full by `/impeccable document` once the first real templates exist.

Chosen by the owner at Gate 1 on 2026-12-02: direction B, "The atelier". This file records the direction as prototyped in `prototypes/directions/src/b.html`. It is provisional until the first real templates exist; re-run `/impeccable document` then.

## Overview

**Creative North Star: "The Bench"**

The site is the workbench seen from the maker's side. It is dark, like a bench under a task lamp, so that photographs and film of hands, tools, drawings and stones are the lit things on it. The story every page tells is how a piece is made: a stone chosen against its report, a drawing made for that stone, metal built, the stone set, the piece finished. One warm signal colour, the red-orange of a marking pencil, picks out what matters: the current stage, the next action.

Reading is done in daylight. Journal articles, policies and long text switch to a paper ground with ink text, on purpose, and return to the dark bench afterwards.

The name "The Bench" is my proposal and awaits the owner's confirmation.

**Key Characteristics:**
- Dark ground, lit photography, one signal colour.
- Process shown as sequence: numbered stages, a ruler, a deck of plates dealt as you scroll.
- A characterful grotesque for everything read, a mono for everything measured.
- Actions live in a floating dock under the thumb.
- Not: black and gold, script or fashion serifs, sparkle, carousels, category tiles, offer banners, trust-badge strips, pop-ups.

## Colors

- **Ground `#14181b`**: graphite with a little blue. The bench. Never pure black.
- **Chalk `#e9e6df`**: warm off-white for text and lines on the ground.
- **Mute `#9ba3a8`**: secondary text on the ground. 6.9:1 on ground.
- **Signal `#e8643c`**: the only accent. Stage numbers, kickers, the primary action, progress. On paper it darkens to `#a93612` to hold contrast.
- **Slate 1 to 5**: tonal steps for media slots that have no media yet, and for layered surfaces. They are placeholders, not decoration.
- **Paper `#eceae4` and Ink `#15191c`**: the reading ground and its text.

Signal is never used for large fills other than the primary button. Text on a signal button is ground-coloured on the dark theme and white on paper.

## Typography

Two families, self-hosted and subset.

- **Bricolage Grotesque** (variable, optical size axis): display, headings, body and reading text. Display is set tight (`-0.05em`) and close-leaded (`0.9`), sentence case, usually three short lines. The home headline arrives as an outline, like a drawing, and is then filled.
- **DM Mono**: labels, measures, stage counters, captions on media, table row headings. Uppercase, 12.5 px minimum. Never used for a sentence longer than a line or two.

Body text is 16.5 px on the ground and 18 px on paper. Nothing a person reads is smaller than 12.5 px.

## Layout

- Designed at 360 to 390 px first. One column, 20 px gutters, 56 px between sections.
- Media runs to the gutters or full-bleed; text holds to about 34 characters for secondary copy.
- The first screen of the home page is one film or photograph filling the viewport, with the headline at the foot.
- Pinned sequences use native scroll with `position: sticky`. Scroll speed is never altered.
- Desktop is an adaptation still to be designed. Nothing here describes it yet.

## Elevation & Depth

Flat, with two exceptions. The dock and the header sit on a blurred, semi-opaque layer so content can pass beneath them. The stage deck uses real depth: cards behind the current one are smaller, higher and darker, and a finished card is dealt off to the left.

No drop shadows on content. No glow.

## Shapes

Small radii that read as cut, not soft: 6 px on plates, 10 px on cards, 12 px on controls, 18 to 20 px only on the dock and the sheet. Hairline rules (`1px`, chalk at 16%) divide content. The ruler, a row of measurement ticks, is the one recurring motif and it moves with scroll progress.

## Components

- **Dock.** Fixed above the bottom edge. One primary action on most pages ("Request a consultation"); on a piece, "Enquire" beside the primary action.
- **Menu.** A full-screen modal dialog. Six numbered entries in display type, each with a one-line description, then actions at the foot. Opens with a staggered rise; closes on Escape or the close control.
- **Sheet.** A bottom sheet for the consultation request and enquiries. Follows the finger exactly while dragged and closes on distance or velocity.
- **Stage deck.** Five plates for the five stages of making. Scroll position sets the stage; the stage number, ruler and text change with it.
- **Compare.** A slider between the sketch and the finished piece.
- **Gallery and viewer.** Swipe between images with a position indicator; tap to open a viewer with pinch-zoom, pan and double-tap.
- **Bench card.** A piece's specification as a grid of labelled cells.
- **Media slot.** Until real media exists, a flat slate block at the intended proportion, labelled with what belongs there.
- **Answer block.** In articles, the direct answer set larger with a signal rule at the left.

Motion: entrances ease out; interface transitions are under 300 ms except sheets, the menu and the deck; only `transform`, `opacity` and `clip-path` animate. Everything has a `prefers-reduced-motion` path.

## Do's and Don'ts

- Do let one photograph or film hold the screen.
- Do caption every image with something true: what it is, and in the finished site, piece, stone, year and photographer.
- Do keep the signal colour for the one thing that matters on each screen.
- Don't put stand-in or stock photographs into the real site. The stand-ins in the prototype are reference only (`prototypes/directions/standins/CREDITS.md`).
- Don't add a second accent colour.
- Don't set long text in the mono, or in capitals.
- Don't take over the scroll.
