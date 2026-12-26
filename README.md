# kirthidiamonds.com

The new site for Kirthi Diamond Jewellery: the public site, the admin at `/admin`, and the verification engine. Next.js (App Router), React 19, TypeScript strict, Payload CMS 3 and Postgres, in one app.

The site is not live yet. Start with [docs/launch.md](docs/launch.md): it says what comes when, and who does it. [PRODUCT.md](PRODUCT.md) says what the site does and does not do, [DESIGN.md](DESIGN.md) how it looks, [docs/runbook.md](docs/runbook.md) how it is run. [docs/mail.md](docs/mail.md) and [docs/listings.md](docs/listings.md) cover one subject each.

Until the site is live the work is gathered in the branch `phase-4-templates`: begin yours there, and send your pull request there. `main` holds only the first documents.

## Run it

Node 22.23.5 (see `.nvmrc`), pnpm 10 and a Postgres 16 database.

```bash
cp .env.example .env
```

```bash
pnpm install
```

```bash
createdb kirthi
```

```bash
pnpm dev
```

On your own machine the first account created at `/admin` becomes the owner. On the real site nobody can take it by coming first: see [docs/runbook.md](docs/runbook.md).

## Try something out

```bash
pnpm try
```

opens a copy of the site that nobody else sees: with a database of its own, a stand-in for the file store and somebody to sign in as. It says where the copy is and which password it has. No mail leaves it, and when it is stopped with Ctrl and C, its database and its files go with it. `pnpm try --dev` is the same for work on the code, where every change is seen at once. `pnpm try --texts <folder>` loads prepared texts as drafts first.

## Check it

```bash
pnpm verify
```

One command. It type-checks, lints, runs the tests, creates a throwaway database, builds, starts the app and checks it: crawl, addresses and redirects, structured data, content rules, security, script size, every page at six widths, accessibility, the keyboard, Lighthouse, the empty Boutique, and every kind of page full and nearly empty. It opens pages in Safari's engine where that is installed, asks as each crawler by name, does what staff do in the admin, rehearses a deployment and the loss of the database, looks up known faults in the packages, and plants faults on purpose to see whether the checks notice them. It writes `verify-report/index.html` and `report.json`, then deletes the database. Test pieces exist only there. On a quiet machine it takes 15 to 20 minutes, and as long on GitHub, where it runs in four parts beside each other (`scripts/verify/parts.ts`).

```bash
pnpm verify --url https://example.com
```

checks the live site, or a version that waits to go live, without building or creating anything. [docs/runbook.md](docs/runbook.md) says how this runs by itself every night ("The nightly check").

## Where things are

| Path | What |
|---|---|
| `src/collections`, `src/globals`, `src/blocks` | Content types, settings and the shared content blocks |
| `src/access`, `src/hooks` | Roles and the rules that guard publishing |
| `src/lib` | Logic, most of it with tests: vocabulary, redirects, provenance, what may be shown, gold rate and prices, requests, storage, health, deployment, structured data |
| `src/app/(frontend)` | Public pages |
| `src/proxy.ts` | Redirects, one host, one spelling per address |
| `scripts/verify` | The verification engine |
| `tests` | Unit and integration tests |
| `docs` | Discovery, decisions, reference study, the staff handbook and the runbook |
| `prototypes` | The design direction preview. Stand-in images there never ship. |

## Rules the code enforces

- Nothing is published with a banned word, an image without alt text, or media without complete provenance. A word that is banned later stays on the pages that already hold it, and the admin lists them.
- Provenance has two values, "original" and "AI-extended from an original". There is no third.
- The Boutique has no pieces until someone adds one. Nothing is seeded.
- Bridal stories and commissions need recorded consent.
- When the address of a published page changes, the old one leads to the new one in one step, unless another page has been given the old address.
