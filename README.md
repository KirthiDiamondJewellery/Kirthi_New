# kirthidiamonds.com

The new site for Kirthi Diamond Jewellery: the public site, the admin at `/admin`, and the verification engine. Next.js (App Router), React 19, TypeScript strict, Payload CMS 3 and Postgres, in one app.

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

## Check it

```bash
pnpm verify
```

One command. It type-checks, lints, runs the tests, creates a throwaway database, builds, starts the app and checks it: crawl, addresses and redirects, structured data, content rules, security, script size, every page at six widths, accessibility, Lighthouse, and the empty Boutique. It writes `verify-report/index.html` and `report.json`, then deletes the database. Test pieces exist only there.

```bash
pnpm verify --url https://example.com
```

checks a deployed site without building or creating anything.

## Where things are

| Path | What |
|---|---|
| `src/collections`, `src/globals`, `src/blocks` | Content types, settings and the shared content blocks |
| `src/access`, `src/hooks` | Roles and the rules that guard publishing |
| `src/lib` | Logic with unit tests: vocabulary, redirects, provenance, structured data |
| `src/app/(frontend)` | Public pages |
| `src/proxy.ts` | Redirects, one host, one spelling per address |
| `scripts/verify` | The verification engine |
| `tests` | Unit and integration tests |
| `docs` | Discovery, decisions, reference study, the staff handbook and the runbook |
| `prototypes` | The design direction preview. Stand-in images there never ship. |

## Rules the code enforces

- Nothing is published with a banned word, an image without alt text, or media without complete provenance.
- Provenance has two values, "original" and "AI-extended from an original". There is no third.
- The Boutique has no pieces until someone adds one. Nothing is seeded.
- Bridal stories and commissions need recorded consent.
- A changed address leaves a one-hop redirect behind.
