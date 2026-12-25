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
| `CRON_SECRET` | Scheduled publishing and the daily gold rate do not run. |
| `SMTP_…` | The site sends no mail. Enquiries are still stored in the admin. |
| `INDEXNOW_KEY` | Bing hears of changes later. |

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
- Only a database on the same machine is altered while developing. Every other one changes by migration.

## When something breaks

- **`/health`** answers 200 when the site can do its work and 503 when it cannot: the database does not answer, or the host has stopped making its timed calls for a day. Let a service outside look at it every five minutes and tell a person. The host cannot report that it is down itself.
- **The first screen of the admin** shows the owner the faults the site noted, how often each came and on which page, without anything a visitor typed. The last figure of a fault's kind is the number to look for in the host's log. It also shows plans that did not happen and requests whose mail did not go out.
- **The database is gone:** pages that were built stay. All others say that the fault is ours and give the numbers of the boutiques. A request that cannot be stored is not thanked for. When the database is back the site recovers without a restart.
- Nothing is saved without its line in the audit log. When the log cannot be written, the person is told that nothing was saved.

## Safe connections (HSTS)

Browsers are told to use only https for one day. After a quiet week raise it to 30 days, and a month later to a year, in `next.config.ts`. Visitors' browsers hold on to it, so a mistake cannot be taken back quickly. Add subdomains only when every subdomain, mail included, answers over https.
