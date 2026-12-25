# Running the site

For the person who looks after the site. The people who write in it need the [handbook](handbook/README.md) instead.

## Settings on the host

Every setting is listed in `.env.example`. Secrets are typed into the host's settings and nowhere else: not into a file, a chat or an e-mail.

| Setting | Without it |
|---|---|
| `DATABASE_URL` | Nothing works. Give **Production** and **Preview** different databases. |
| `PAYLOAD_SECRET` | Nobody can sign in. A long random value. Changing it signs everybody out. |
| `NEXT_PUBLIC_SITE_URL` | Addresses in the sitemap, in shared links and in e-mails are wrong. |
| `BLOB_READ_WRITE_TOKEN` | Photographs cannot be uploaded. |
| `CRON_SECRET` | Scheduled publishing, the daily gold rate and the nightly round do not run. |
| `SMTP_…` | The site sends no mail. Enquiries are still stored in the admin. |
| `INDEXNOW_KEY` | Bing hears of changes later. |
| `BEHIND_CLOUDFLARE` | Right as long as the domain does not run through Cloudflare's proxy. Once it does, set it to `yes`: otherwise all visitors look like a few, and the limit on requests refuses real ones. Take it away when the proxy is switched off, because then anybody could invent an address. |
| `DATABASE_POOL_MAX` | Five connections for each running copy of the site. Lower it when the database says it has too many. |

The live site refuses to be deployed without the first five, and names every one that is missing. `vercel.json` tells the host which command to run (`pnpm build:deploy`); do not type another build command into the host's settings.

## The first deployment

1. Set `NEW_DATABASE` to `yes` for Production, for this one deployment. Without it the deployment stops at an empty database, because on a site with content an empty database means a wrong address.
2. Deploy, then remove `NEW_DATABASE`.
3. Make the owner's account. The live site refuses to register a first account over the net, so that no stranger can take it. On a machine that has the live settings:

```bash
pnpm owner:link name@example.com
```

It prints a link with which the owner chooses their own password. The link works once, for a day. Whoever has it has the account, so it goes to the owner alone.

## Old addresses

Once, after the pages are in:

```bash
pnpm load:addresses
```

This puts the addresses of the former site (`src/data/oldAddresses.ts`) under **Redirects** in the admin. It can be run again; whatever somebody changed there stays. Each rule rests until the page it leads to is published, and the first screen of the admin lists the ones that still wait. On the day of the move that list must be empty. Marks of a campaign after the question mark (`?utm_source=…`) are kept.

`pnpm verify` opens every address that stays and follows every old one to its page.

## Somebody has lost their password

"Forgot password" on the sign-in page sends a link by mail. If mail is not set up or does not arrive, the same command gives a link for any account that exists:

```bash
pnpm owner:link name@example.com
```

It never changes what that person may do.

## What a deployment does to the database

`pnpm build:deploy` first looks at the database, then brings its tables up to date, then builds.

- The live site leaves a mark in its database. A preview or a laptop that was given the live address finds the mark and stops. Nothing is changed.
- When the tables cannot be brought up to date, the deployment stops and the site that is running stays as it is.
- Before a deployment that changes tables, take a backup in the database host's settings.
- To go back, restore the backup taken before. `pnpm payload migrate:down` undoes everything that was applied in one go, so use it only when the migration to undo was the only one in its batch.
- Only a database on the same machine is altered while developing. Every other one changes by migration.

## When something breaks

- **`/health`** answers 200 when the site can do its work and 503 when it cannot: the database does not answer, the host has made no timed call for a day or never made one, or something that was planned has waited for an hour past its time. Let a service outside look at it every five minutes and tell a person. The host cannot report that it is down itself.
- **The first screen of the admin** shows the owner the faults the site noted, how often each came and on which page, without anything a visitor typed. The last figure of a fault's kind is the number to look for in the host's log. It also shows plans that did not happen and requests whose mail did not go out.
- **The database is gone:** pages that were built stay. All others say that the fault is ours and give the numbers of the boutiques. A request that cannot be stored is not thanked for. When the database is back the site recovers without a restart.
- **A photograph that must not be seen any more** is taken off in the admin (**Take it off the site**). The site then tells the host to throw away the sizes it has made of it. If the first screen of the admin says that this did not work, remove them by hand: in the host's project open **CDN**, then **Caches**, press **Purge**, choose **Delete** and **Source Image**, and enter the address `/api/media/file/` with the file's name as the admin shows it (a space is written `%20`). After the first deployment, try once whether it works: open a photograph on a page, copy the address of the picture (it begins with `/_next/image`), take it off, and open that address again. It must not show anything.
- Every night, ten minutes past midnight in India, the host calls `/housekeeping`. All pages are made new, so that nothing that follows the calendar stays behind on a page that is seldom opened, and photographs whose right has ended are forgotten.
- Nothing is saved without its line in the audit log. When the log cannot be written, the person is told that nothing was saved.

## The nightly check

Every night at 2:17, India time, GitHub opens the live site and looks for faults (`.github/workflows/live.yml`): every page and link, the words, the pictures, what strangers may do, six screen sizes, the browser of the iPhone, the speed. What it found stands on the first screen of the admin and under **Settings**, **Last check of the site**. There the house also says who gets a mail. It sends no request from the form and changes nothing in the content.

It does nothing until it is switched on, once the site is live, the repository is private and the file is in the branch `main`:

1. In the repository at GitHub open **Settings**, **Secrets and variables**, **Actions**. Under **Variables** add `LIVE_URL`, the address of the site: `https://` and nothing behind the name.
2. Under **Secrets** add `CRON_SECRET`, the same value as at the host. Without it the site does not listen to the check.
3. At the host open **Settings**, **Deployment Protection**, **Protection Bypass for Automation** and make a secret. Add it at GitHub too, as `VERCEL_AUTOMATION_BYPASS_SECRET`. With it the host does not take the check for an attack.
4. Open **Actions**, **live**, **Run workflow** and leave the address empty. When the run is through, look at the first screen of the admin.

| It says | What to do |
|---|---|
| A check failed | Open the report: the address stands in the mail and in the admin, and the report itself at the foot of that page at GitHub, as `verify-report`. The summary above it says the same in short |
| It stopped before the end | The same page shows how far it came and why. Start it again there |
| It has not reported since | At GitHub under **Actions**, **live**: did it run? If a run is red at **Tell the site**, one of the two values of steps 1 and 2 is wrong or missing |

**A version that waits to go live** is checked in the same place before it is let through: **Run workflow**, with its address, `https://….vercel.app`. The result stands in the summary of that run alone, never in the admin. In the project folder it is `pnpm verify --url https://….vercel.app`, with the secret of step 3 in `VERCEL_AUTOMATION_BYPASS_SECRET`. The check wants such an address to keep search engines away, and says so when it does not.

One page of every kind is measured for speed each night, and at least two others; the others take turns.

## Back to the version before

When a deployment has broken something, go back first and look for the reason afterwards.

1. On the host's project page, on the tile of the live deployment: **Instant Rollback**, choose the last good one, confirm. It takes a few seconds.
2. Look at `/health`, the home page and a piece.
3. The database is not turned back. Texts and photographs that were changed since stay changed. Settings of the host stay those of the older deployment.
4. New versions do not go live by themselves any more. When the repair is deployed and looked at, press **Manage** on the same tile and choose it.

This works because a new version only ever *adds* to the tables. What is no longer used is taken out of the tables one version later, when nobody will go back any more. A migration that removes or renames something in use has to wait for that.

## Backups

The database host makes one every day on its paid plan. Make one yourself before every deployment that changes tables and before the move, on a machine that has the live address:

```bash
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" --file kirthi-backup.dump
```

The file holds the names and phone numbers of customers. Keep it where the house keeps such papers, never in this repository, and delete it when it is no longer needed. `pg_dump` has to be at least as new as the database. Photographs and film are not in it: they lie in the host's storage, and nothing there is thrown away except by deleting it in the admin.

**Bringing a backup back.** Never over the live database, always into a new, empty one beside it:

```bash
pg_restore --no-owner --no-privileges --exit-on-error --dbname "$NEW_ADDRESS" kirthi-backup.dump
```

Then give the new address to the live site as `DATABASE_URL` and deploy. The old database stays untouched until everybody is content.

**A copy for a preview** carries the mark of the live database, so a preview refuses it. Say that it is a copy, and take the customers out of it:

```bash
psql "$COPY" -c "COMMENT ON TABLE payload_migrations IS NULL" -c "DELETE FROM enquiries" -c "DELETE FROM payload_jobs"
```

Rehearsed on 25 December 2026 with a small database: backup, restore into a second one, the same content on both sides, the preview refused until the mark was taken off. To be repeated with the real one before launch.

## Safe connections (HSTS)

Browsers are told to use only https for one day. After a quiet week raise it to 30 days, and a month later to a year, in `next.config.ts`. Visitors' browsers hold on to it, so a mistake cannot be taken back quickly. Add subdomains only when every subdomain, mail included, answers over https.

## Loading the prepared texts

The pages, boutiques, policies, articles, questions, dates and techniques that were prepared for the house lie in a folder of their own, never in this repository. One command puts them into the admin as drafts, where the house reads, changes and publishes them. On a machine that has the live settings, with the version of the site that is deployed:

```bash
pnpm load:texts ../texts
pnpm load:texts ../texts write
```

The first only looks. It names the database, what it would make, and under "Before it is published" what each text still lacks. A mistake in the files is named, and then nothing at all is loaded. The second writes, and says the same again. Nothing goes on the site by it.

It can be stopped and run again at any time. Run it again when the files have changed, or when photographs have come into the library: "heritage-1" in a text is the file heritage-1.jpg. Only what has changed is renewed. What somebody in the house has written, changed, planned, published or thrown away stays as it is, and is named under "Left as it is". Something that was deleted for good is made again only when its name stands behind the command:

```bash
pnpm load:texts ../texts write "/heritage"
```

Two things are different. The home page has no drafts, so its words are put in by hand. Dates and techniques have none either: they are written as long as no page on the site shows their list, and by hand after that. How the files have to look stands at the top of `src/lib/preparedFiles.ts`.
