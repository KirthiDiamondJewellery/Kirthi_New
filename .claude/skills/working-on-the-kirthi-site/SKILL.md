---
name: working-on-the-kirthi-site
description: Use when changing anything in this repository (public pages, the Payload admin, checks, migrations, papers, prepared texts), when a test or a check here fails for no obvious reason, and before saying that something here works or is finished.
---

# Working on the Kirthi site

A jewellery house in Kochi and Calicut. Two groups depend on this site: clients, who have to be able to trust every sentence and every price, and staff who are not technical and work on phones. The owner decides. `docs/decisions.md` holds what was decided, `docs/decisions-needed.md` what is still open.

## What never bends

- **Nothing about the house is invented.** No fact, figure, period or promise that is not in `docs/decisions.md` or typed by the house into the admin. Where the owner has given the words, those stand, and no fuller ones. What nobody has confirmed is a box that is empty or a switch that is off, with a note that says what empty means.
- **Nothing is made from nothing.** No generated pictures or films. AI may extend a real photograph only with its original in the library and the owner's approval on record. Stand-ins live under `prototypes/` and never ship.
- **The Boutique starts empty.** Nothing is seeded in any environment that the house sees. Test entries exist only in throwaway databases.
- **The owner publishes.** Programs load drafts. Publishing a text, merging into `main`, going live, spending money and writing to anybody outside need the owner's yes in the chat.
- **As long as the repository is public**, nothing private goes in: names of clients, mail addresses of people, keys, unapproved texts, weaknesses of the live site.
- **Words**: plain, short, British spelling. No superlatives, no exclamation marks, no dash as punctuation, none of the words in the admin's list "Banned vocabulary". A message says what happened and what to do next.
- **Phones first**: 390 and 360 px before anything else, targets of 44 px, readable at 200 percent text, everything usable with a keyboard and without movement.

## Before the first edit

1. Read what the change touches: the paper (`PRODUCT.md`, `DESIGN.md`, `docs/handbook/README.md` for staff, `docs/runbook.md` for whoever runs it) and then the code. The code is right where the two differ; mend the paper.
2. What `AGENTS.md` says of Next.js is true of Payload too: read `node_modules/payload/dist/` for the thing you are about to use. [traps.md](traps.md) lists what has already cost hours here.
3. `pnpm try --dev` opens a copy of the site with a database of its own and somebody to sign in as.
4. `README.md` names the branch that gathers the work, under "Run it". Yours begins there, and your pull request goes there.

## A change is finished when

- a test fails without it and passes with it. For what staff or strangers send, the test sends it the same way: through the REST API or the page, not through the local API, which skips the rules;
- you have looked at it: the page or the screen of the admin, at phone width, as a picture;
- the box, the note beneath it, the handbook, the runbook and `.env.example` say what is true now;
- new boxes have run through `pnpm generate:types`, and `pnpm payload generate:importmap` after a new admin component; new columns have a migration;
- `pnpm verify` is through, here or on GitHub, and you can show its output. [checks.md](checks.md) says how to run parts of it, how to add a check and how to take new comparison pictures.

## Mistakes that look like success

| It looks right because | but |
|---|---|
| the test passes | it never failed: take the repair out and see |
| something is refused, as it should be | it may be refused for another reason, because the test sent it incomplete: send it whole, and expect the exact sentence |
| a check is green | it looked at nothing: a new check needs a planted fault (`scripts/verify/planted.ts`) |
| the page is right after a build | its data came from the build; change something in the admin and look again |
| the admin works at 1440 px | staff see it at 390 px, where Payload folds its buttons into a menu |
| the migration runs in `pnpm verify` | the tables there are empty, those of the live site are not: run it once on a throwaway database that holds entries and their versions |
