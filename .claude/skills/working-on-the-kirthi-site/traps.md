# Traps

What has already cost hours here. Payload 3.94, Next.js 16.4. When a version changes, look again before you rely on a line.

## Payload: saving and publishing

- In hooks `originalDoc` and `previousDoc` are the **newest version**, which may be a draft, not what visitors see.
- An update without `draft=true` and with `_status: 'draft'` takes a page off the site, and it checks the whole newest draft on the way. `src/lib/draftSave.ts` makes sure that a page can always come down.
- `payload.create` without `draft: true` checks every rule, whatever `_status` says. Over REST a draft needs `?draft=true`.
- `beforeOperation` runs before the access rules, and again for every look-up that another hook makes with the same request. Ask for `operation` first.
- Restoring a version of an entry runs the hooks. Restoring a version of a **setting** (global) runs none but `beforeOperation`: `globalRestoreRules` stands there for that.
- A look-up with the same `req` gives `req` a new `context`. Notes for later hooks have to be made on a copy (`isolateObjectProperty`), or they are gone.
- A failed insert ends the whole transaction. No `Promise.all` over queries of one transaction.
- The first account of an empty database becomes its owner, whatever role was asked for.
- A box whose `condition` is false is not checked. It keeps what was typed, though, and the rules for publishing read it: they then name a box that nobody sees. Its own `validate` replaces the standard check, "required" included.
- An upload box with `filterOptions` refuses what the filter leaves out, also over the API.
- A relationship to something in the trash comes back as `null`, one to something deleted for good as a bare number.
- `payload run script.ts --flag` swallows everything that begins with `--`. Give words.

## Payload: what staff see

- A refusal is shown whole only if the answer has a `message` at its top. Otherwise each error is cut at the first colon and split at commas. `src/hooks/wholeSentence.ts` cares for that everywhere but in the window for many uploads.
- Payload's form writes its own state right after it appears, so a value set by a component on mounting is lost: wait a moment.
- After every change a form asks the site which boxes belong on it. Payload 3.94 overlooks a choice that is made just before that answer arrives. `src/components/admin/InTurn.tsx` holds such an answer back until nobody has touched the form for a moment.
- "Create new" saves an empty draft at once. `src/lib/tidy.ts` clears away what nobody ever wrote into.
- The window for a link in a text saves a half-typed address first and the rest a moment later.
- Screens change their shape at 1024 px, not at 900 as the public site does.

## Next.js

- Every public page is kept for five minutes and made anew when something is published (`src/hooks/revalidate.ts`). To renew a page with a variable part by its pattern, the path must contain the group: `revalidatePath('/(frontend)/shop/[slug]', 'page')`.
- A page that a visitor asks for while a change is being stored has read the old state, and Next.js keeps it as if it were the newest. So everything is made new once more five seconds later. Whoever renews a page in another way has to do the same.
- Next.js fetches the page behind a link in view only for kinds of pages of which the build made one, and says nothing when it does not. Every tap then waits for the line. So each page with a changing address hands the build one address that belongs to nothing (`NO_ENTRY` in `src/lib/ahead.ts`). The check `ahead` names a kind that was forgotten.
- `src/proxy.ts` answers every address it does not know with 404. A new address without a page of the CMS has to stand in its list `BUILT_IN`.
- Values in `env` of `next.config.ts` are written into the program when it is built.
- Messages of errors thrown on the server never reach the browser in a built site.
- `draftMode()` is always off inside the proxy.
- A server started on a used `.next` folder serves pages of the run before until something renews them.

## Styles

- The stylesheet stands in the order in which it came about, and later rules win. When an effect goes, the rule that took it back in some other place goes as well: one that stayed behind (`padding-left: 0` under the mouse) made every button jump by 20 px for weeks.
- What the mouse points at changes its colour or gets a line. It never moves; the check `staysPut` looks after that.
- A window that lies over the page (`<dialog>`) can itself be scrolled. A browser does so to show the button that gets the focus, and what should slide up then stands there at once. `dialog.sheet` has `overflow: visible` for that reason; the check `comesUp` looks after it.
- Parts of a line that stand apart only through the styles run into one another for an AI assistant, which reads without them. Put a space between them (`{' '}`); the check `crawlers` names what runs together.

## Phones

- An iPhone moves the page beneath an open window to make room for its keyboard, and leaves it there. `src/components/Behaviours.tsx` puts it back where it stood.
- An iPhone enlarges the page when a box with letters below 16 px is touched, and does not go back. The boxes of the admin have 16 px on a touch screen (`custom.scss`).
- Of two quick taps an iPhone tells the page the touches of the first alone, and then a `dblclick`. Whatever counts two taps has to listen to that as well, and count once (`stage.ondblclick` in `Behaviours.tsx`).
- Safari draws the ring of the keyboard round the first button of every window that opens, after a tap as well (`showModal`). `html` has `data-touched` while a finger or a mouse is used, and the stylesheet takes the ring away then. The check `byHand` looks after it.
- The strip beneath Safari's own bar at the foot takes its colour from whatever is fixed or sticky at the lower edge: at least 90% as wide as the screen, and lower than the screen. A window that fills the screen does not count. So the menu ends with `.menu-edge` and the viewer with `.viewer-bottom`.
- Since iOS 26 Safari cuts everything fixed or sticky at the edge of the screen. With the keyboard up a strip of the page shows beneath that edge, and nothing that belongs to a window can cover it. So the page itself goes on there in the colour of the sheet (`.beneath`; the check `goesOnBeneath`).
- A jump to a place in the same page (`href="#…"`) makes an entry in the browser's history that Next.js does not know: on the way back from another page the address changes and the page stays. `onJump` in `Behaviours.tsx` gives the entry what stands in the one before. Whoever calls `history.replaceState` passes `history.state` on, never `null`.
- On the way back the browser puts a page where it was before the page is there. When the tab no longer holds that page, because the phone had thrown the tab away meanwhile, the browser moves the page before it instead. So `onTap` in `Behaviours.tsx` writes into the entry how far down the page is (`down`), and a page that comes late is put there. The check is `whereItWasLeft`.
- A sticky picture that lies outside its `clip-path` until its turn is left out by Chrome on Android (133) until the page has moved on by some hundred pixels, also when a finger rests. It has to touch the cut: a clear foot of 1 px on the picture does it (`.stage` in `styles.css`). `will-change` does not help, newer Chromium on a computer does not show it, and only a picture of the glass proves it (`scripts/verify/told.ts` measures the foot).
- Safari asks for a film in pieces and plays none that comes in another way. A stand-in for the file store has to answer `Range` with exactly those bytes.
- A window at most 420 px high is a phone on its side: no bar stays at an edge there, and the header holds the buttons.

## Pictures and files

- `sharp(...).stats()` and `.metadata()` measure the picture as it came, whatever stands before them in the chain. Write the part you mean into a buffer first.
- The host keeps a converted picture for as long as the file's own header allows. A photograph that is taken off the site is removed there at once (`src/lib/pictures.ts`).
- Browsers send large files straight to the store. The site sees only the form that follows, and checks the file again then.

## Machine

- Playwright's Chromium is there; do not install browsers. If a screenshot fails with "Unable to capture", memory is short: close something and try again.
- A session of Claude in the cloud reaches addresses with https and nothing else: no database on the net, no mail server. Do not look for a way round. The commands against the live site (`docs/runbook.md`) run on an ordinary computer, or on a small machine of the host's that is thrown away afterwards (Vercel Sandbox, in `bom1`): packages first, then its line cut to the database, the secrets last and through standard input.
- A small database has room for some 4,000 locks, and reading an entry with its links locks every table it touches. `tests/int/locks.int.spec.ts` shows how to count them.
