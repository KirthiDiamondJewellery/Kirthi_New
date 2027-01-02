# Tests and checks

## Running parts

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/some_test_database npx vitest run --config ./vitest.config.mts tests/int/publishing.int.spec.ts
```

One file. The database is emptied first, so its name must contain "test" or "verify". Two runs on one database at the same time ruin each other. A test finds every setting of `.env.example` empty, whatever machine it runs on (`vitest.setup.ts`): it sets itself what it needs, with `vi.stubEnv`.

```bash
pnpm verify --only types,lint,schema,build
```

`--only` and `--skip` take the ids at the head of each check in `scripts/verify/`. `build`, `first-account`, `crawl` and `engine` always run. A full run takes 15 to 20 minutes on a quiet machine and writes `verify-report/`. On a busy machine only the speed scores are worthless, everything else holds.

On GitHub a run is shared out over four machines beside each other and takes as long as here (`scripts/verify/parts.ts` says which check runs where; one that stands in no list there belongs to the part `site`). A last job, `verify`, joins the four reports into one, and it is the one that counts: a part that broke off without a report makes it fail. Put a check that takes more than three minutes into the shortest part.

On GitHub the checks run on every pull request, on `main`, and on the working branches named in `.github/workflows/verify.yml` when the message of the last commit contains `[verify]`. Safari's engine runs only there. Before a version goes live the host waits for two checks: this one, and `live.yml`, which looks at the version itself at its own address (`docs/runbook.md`, "Every later deployment").

In a private repository a complete run takes 56 of the some 2,000 minutes a month that GitHub gives away (`docs/runbook.md`, "The nightly check"). So run the whole check here while you work, and write `[verify]` only into the commit that is meant to go in.

## A new check

1. Write it where its kind stands: `site.ts` (any site, also the live one, with `--url`), `templates.ts` (full and nearly empty pages in the throwaway database; a check of `site.ts` reads them only when it stands in `READERS` in `filled.ts`), `admin.ts` and `editing.ts` (what staff do in a browser), `look.ts` and `keys.ts` (sizes, distances, keyboard).
2. A check that looks at nothing must fail: count what it looked at.
3. Plant a fault that it has to notice (`planted.ts`): the smallest change to an answer of the site that would be the real mistake. The check `planted-faults` breaks the site in each of these ways and expects a complaint.
4. If it cannot run against the live site, put its id and its title into `ONLY_HERE` (`onlyHere.ts`), so that the nightly run says what it leaves out.
5. The stand-in for the file store lies in the same program as the checks. Once it is open, start every command with `await runBeside(...)`: `run(...)` stops the whole program, and a command that asks the store something waits for ever. A test watches over that.
6. Whoever publishes something and looks for it waits for it (`until`), and says how long it took: a page is made new once at once and once more five seconds later.
7. Inside `page.evaluate` give no function a name: the program that runs the scripts wraps named functions in a helper that the page does not have.

## A new box

It has to do something. `tests/int/effectSections.int.spec.ts` goes through every box of every section by itself, writes into it, publishes, and looks at the page. A new section needs a line in `filled` there, with what it is filled with. A box that is for staff alone stands in `FOR_STAFF`, with the reason.

No check ever asks YouTube, Vimeo or Google for anything. `scripts/verify/elsewhere.ts` catches what a frame asks for, reads the address, and answers it itself.

## Comparison pictures

They lie in `tests/visual/`. A missing one is a failure, and the picture that was taken waits in `verify-report/screens/<name>.now.png` (with a difference also `.diff.png`), on GitHub in the report of the run. After a change on purpose open it beside the old one, and copy it over the old one when nothing but your change is to be seen. Only when all of them are to change:

```bash
UPDATE_BASELINES=1 pnpm verify --only template-piece,template-pages,template-stories
```

This compares nothing and writes every picture anew. Git calls most of them changed even when nothing is, because the grain of the test photographs is drawn by chance. Open them all: a picture nobody has looked at proves nothing.

## Migrations

Tables follow the code by themselves only in a database on this machine, and never with `NODE_ENV=production`. Every other database changes by migration. Writing one opens no database:

```bash
PAYLOAD_SECRET=x pnpm payload migrate:create what-it-does --skip-empty
```

Never point `pnpm dev` at a database that will be migrated later. The sections of a page lie in one column, so a new box in a section needs no migration, and a new section none either. A change of a section that needs old data in another shape does.

Taking tables or columns away: first deploy code that no longer reads them, then drop them with the next deployment (`docs/runbook.md`, "A change of the tables").
