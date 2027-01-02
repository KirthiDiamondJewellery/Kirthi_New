# Running the site

For the person who looks after the site. The people who write in it need the [handbook](handbook/README.md) instead.

"The host" is Vercel, on whose computers the site runs. "The database host" is Supabase, the one recommended in [decisions.md](decisions.md). With another one the pages and buttons have other names. Commands are typed in the folder of the repository.

| What you have to do | Where to read |
|---|---|
| Put the site online for the first time | [Settings on the host](#settings-on-the-host), [Before the first deployment](#before-the-first-deployment), [The first deployment](#the-first-deployment), [Moving the domain](#moving-the-domain), in this order |
| Put a new version online | [A change of the tables](#a-change-of-the-tables), [Every later deployment](#every-later-deployment) |
| Repair something | [When something breaks](#when-something-breaks), [Back to the version before](#back-to-the-version-before), [Backups](#backups) |
| Let somebody in again | [Somebody has lost their password](#somebody-has-lost-their-password), [Somebody has lost the phone](#somebody-has-lost-the-phone) |
| Look after it while it runs | [The nightly check](#the-nightly-check), [Once a month: the packages](#once-a-month-the-packages) |

On 26 December 2026 nothing in this paper had been tried at either host. What happens there was read in their documents. Everything else was tried on a computer or on GitHub's machines, with stand-ins for the store, the mail server, the pooled address of a database, the secure address and the host's lock.

## Settings on the host

Every setting is listed in `.env.example`. In the project at the host they are typed in under **Settings**, **Environment Variables**, once for **Production**, the live site, and once for **Preview**, the trial versions.

- Secrets are typed in there and nowhere else: not into a file, a chat or an e-mail. There are two exceptions, both short. [Commands against the live site](#commands-against-the-live-site) read two of them from a file that is deleted afterwards. The commands under [Backups](#backups) take theirs from one window, which is closed afterwards.
- Keep a copy of `DATABASE_URL`, `PAYLOAD_SECRET`, `BLOB_READ_WRITE_TOKEN` and `PAPERS_READ_WRITE_TOKEN` in a password manager. The commands below need them, and the host never shows a setting of the kind "Secret" again.
- **A changed setting counts only from the next deployment.** Open **Deployments**, press the three dots beside the one marked **Current**, or the newest while none is, and choose **Redeploy**. Its code has passed the [two checks](#every-later-deployment) already, so it goes live at once. Look at `/health` and the home page then.

| Setting | What it is, and what happens without it |
|---|---|
| `DATABASE_URL` | The pooled address of the database, see [Before the first deployment](#before-the-first-deployment). Without it nothing works. Production and Preview get different databases. |
| `PAYLOAD_SECRET` | A long random value: `openssl rand -hex 32` makes one. Without it nobody can sign in. A new one signs everybody out, and their passwords stay. If the site asks for a second step at sign-in, read [A new PAYLOAD_SECRET](#a-new-payload_secret) before you change it. A request from a page that was open at that moment arrives with the remark that its time stamp is not one of ours, and is mailed like every other. |
| `NEXT_PUBLIC_SITE_URL` | The one address of the site: with `https://`, in small letters, without `www`, and nothing behind it. The sitemap, shared links and mails are made from it. Until the domain is moved it is the address the host has given the site, `https://<project>.vercel.app`. At every other address the pages tell search engines to stay away. |
| `BLOB_READ_WRITE_TOKEN` | The key of the store for photographs and films. Without it none can be uploaded. The store of the live site is for Production alone. |
| `CRON_SECRET` | A long random value too, made the same way. The host proves its timed calls with it. Without it nothing is published at a set time, the gold rate is not read (every hour from 8:45 to 18:45, India time), the nightly round does not run, a mail that failed is not tried again, and the nightly check cannot say what it has found. |
| `PAPERS_READ_WRITE_TOKEN` | The key of a second store, for papers. It gives out nothing without this key, see [The locked store for papers](#the-locked-store-for-papers). Without it certificates go into the first store, and the site takes no signed papers, although every story of a client asks for one. The store of the live site is for Production alone. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | The mail server. Without it the site sends no mail: no requests to the boutiques, no warnings about the gold rate, no result of the nightly check, no links for a forgotten password. Requests are still stored in the admin. Those that came before a mail server was set are not mailed later. |
| `INDEXNOW_KEY` | 32 characters, the figures and the letters a to f. Without it Bing hears of changes later. It stays empty until the domain has moved. |
| `DATABASE_POOL_MAX` | The connections that each running copy of the site may open, five when nothing is typed in. Lower it when the database says that it has too many, but not below three: with one, everybody waits for everybody else. |
| `NEW_DATABASE` | `yes` for one deployment, see [The first deployment](#the-first-deployment). Otherwise empty. |
| `INTERNAL_ORIGIN`, `FILES_DIR` | For a machine other than the host. Here they stay empty. Should the live site ever move to another host, it also needs `VERCEL_ENV=production` there, which Vercel sets by itself. Without it the site takes itself for a trial and does not open the live database. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Not typed in. The host sets it when there is a secret under **Settings**, **Deployment Protection**, **Protection Bypass for Automation**. Trial versions stand behind the host's lock, and with this key the site can read its own list of addresses there. Without it an old address leads nowhere on a trial version. The live site does not need it. |

`TEST_DATABASE_URL`, `VERIFY_ADMIN_DATABASE_URL`, `UPDATE_BASELINES` and `COPY_DATABASE_URL` never go into the host's settings. They are typed for one command, and `.env.example` says for which.

The live site refuses to be deployed without the first five, or when one of them cannot be right, and names everything at once. `vercel.json` tells the host which command to run (`pnpm build:deploy`); do not type another build command into the host's settings.

## Before the first deployment

1. **The plan.** The host's paid plan (Pro). The site asks for a timed call every ten minutes, and on the free plan a deployment fails when it asks for more than one a day.
2. **The project.** Make it from the GitHub repository. Type in no build command and choose no version of Node: both stand in the code. The first attempt stops and names the settings that are missing. That is meant to be.
3. **The database.** On the project's page **Storage**: Supabase, in Mumbai, for Production alone. The region cannot be changed later. Move it to the paid plan before the first customer writes: the free one makes no backups, and stops after a week without use.
4. **Its second door.** Supabase also gives out its tables over the net by itself. It calls this the Data API. The site does not use it, and at each deployment it takes away every right to its tables, so that nobody who has the public key of the project can read what customers wrote. Switch it off all the same: two locks hold better than one, and a backup that is brought back lies open until the next deployment. At Supabase open the project, **Integrations**, **Data API**, and switch off **Enable Data API** before anything is in the database.
5. **Its two addresses.** Press **Connect** at the top of the project at Supabase.
   - **Transaction pooler**, port 6543, is for the site. Type it in as `DATABASE_URL`, with `?sslmode=require&uselibpqcompat=true` behind it.
   - **Session pooler**, port 5432, is for backups. Below it is called `BACKUP_ADDRESS`, with `?sslmode=require` behind it. The tools for backups refuse the word `uselibpqcompat`.

   Both endings ask for an encrypted connection, and without one the site is not deployed. The connection between the two hosts brings settings with other names, such as `POSTGRES_URL`. The site does not read them. In the password, signs such as `@`, `/`, `?`, `#` and `&` are written `%40`, `%2F`, `%3F`, `%23` and `%26`.
6. **The store for photographs and films.** On the page **Storage**: **Create Storage**, **Blob**, access **Public**, region Mumbai. Neither can be changed later, and the site cannot show photographs from a private store. Tick **Add a read-write token env var to this connection**, or there is no `BLOB_READ_WRITE_TOKEN`. The host connects a new store to Preview as well. Take that away on the page of the store, under **Projects**, **Update Project Connection**.
7. **The store for papers.** A second one with a lock, see [The locked store for papers](#the-locked-store-for-papers). The site can go online without it, and then takes no signed papers.
8. **The other settings** of the table above.
9. **The tables.** The files in `src/migrations` make them. `pnpm verify` must find nothing missing under `schema`.
10. **The domain comes last**, when everything works at the address of the host: [Moving the domain](#moving-the-domain).

Trial versions can wait. One without a database of its own is not deployed, which harms nothing. [Backups](#backups) says how to give it one.

## The first deployment

1. Set `NEW_DATABASE` to `yes` for Production, for this one deployment. Without it the deployment stops at an empty database, because on a site with content an empty database means a wrong address.
2. Deploy, then remove `NEW_DATABASE`.
3. See that the second door of the database is shut. The host's settings hold the public key as `SUPABASE_PUBLISHABLE_KEY`. The answer must be an error, not a list, and not an empty one (`[]`) either:

   ```bash
   curl "https://<project>.supabase.co/rest/v1/users?select=id" --header "apikey: <the public key>"
   ```

4. Make the owner's account. The live site refuses to register a first account over the net, so that no stranger can take it. On a machine that has the live settings (see [Commands against the live site](#commands-against-the-live-site)):

   ```bash
   pnpm owner:link name@example.com
   ```

   It prints a link with which the owner chooses their own password. The link works once, for a day. Whoever has it has the account, so it goes to the owner alone.
5. Open `/health`. Every part has to say `ok`; [When something breaks](#when-something-breaks) explains the words. Look again after two days: only after 26 hours does it notice that a timed call has never come.
6. When the boutiques are published, deploy once more. What a visitor reads while the database is gone holds their numbers as they were at the last deployment. As long as there are none, the deployment says so in its log.

## Moving the domain

The whole day, with the way back, stands in [launch.md](launch.md). For the site itself four things count:

1. The bare name is the address of the site. At the host, under **Settings**, **Domains**, add `kirthidiamonds.com` and `www.kirthidiamonds.com`, and set no "Redirect to" on either, although the host suggests one towards `www`. The site sends `www` to the bare name by itself. Both together would send visitors round in a circle.
2. Set `NEXT_PUBLIC_SITE_URL` to `https://kirthidiamonds.com`, type in `INDEXNOW_KEY`, and deploy again without the build cache. Only then change the records of the domain. From this deployment on search engines are let in at the domain, and nowhere else.
3. The admin works at the address of the host too, before and after. At the domain everybody signs in once more.
4. Deploy once more afterwards, so that there is a version to go back to. One from before step 2 must not come back: it was built for the address of the host, and tells search engines to leave the pages out.

## Every later deployment

A new version goes live by itself once two checks at GitHub have passed, and never before. `verify` tests the code on a copy of the site. `candidate` opens the version that waits and looks at it like the [nightly check](#the-nightly-check).

Switch that on once, after the move and after the nightly check. In the project at the host open **Settings**, **Build and Deployment**, **Deployment Checks**, press **Add Checks**, choose **GitHub**, and pick `candidate` and `verify`. A name that is not offered has not run yet: deploy once and look again. **Auto-assign Custom Production Domains** (**Settings**, **Environments**, **Production**, **Branch Tracking**) stays on. Then deploy something small, and see for yourself that it waits.

1. Before a version that changes tables, make a [backup](#backups). The tables are changed while the version is built, not when it goes live.
2. Merge into `main`. The host builds the version with the live settings and the live database, and the checks begin. They take about three quarters of an hour.
3. Look at it yourself in the meantime. Open **Deployments**, then the new version at its own address. That address is locked, so sign in at the host. Look at `/health`, the home page, a piece and an article. The admin works there too, with the live content: whatever is saved there is on the site.
4. If it must not go live, cancel its run at GitHub under **Actions**, **live**. A check that was broken off holds the version as one that failed does.
5. When it is live, look at the same pages at the real address, and sign in to the admin. Whoever has the admin open loads the page anew.
6. If something is wrong: [Back to the version before](#back-to-the-version-before).

When a check fails, the site stays as it was. The run at GitHub says what is wrong. If the fault was not in the site, press **Re-run jobs** there. If no run has begun, GitHub's free minutes may be used up: there are about 2,000 a month. For one version `verify` takes about 60 of them: its four parts run beside each other for less than 20 minutes, and each is counted. `candidate` comes on top. **Force Promote** at the host lets a version go live past both checks: only when leaving the site as it is would be worse.

The host describes it here: https://vercel.com/docs/deployment-checks

## Pages that are open during a deployment

Whoever has a page open when a version goes live stays with the version before it until they load a page anew, for twelve hours at the most. The host calls this **Skew Protection**. It is on from the start, so nothing changes under a visitor's finger. Two things follow from it:

- For those twelve hours the version before has to work with the changed tables. That is one more reason why a migration only adds.
- A version with a hole in its security can be reached for just as long, by strangers who ask for it on purpose too. When the repair is live, shut it off: in the list of **Deployments** open the menu of the deployment with the repair, beside **Visit**, choose **Skew Protection Threshold**, and press **Set**.

Read at the host, not tried yet: https://vercel.com/docs/skew-protection

## A change of the tables

A new field in the code needs a new column in the database. On a developer's own machine that happens by itself. For every other database it is written down as a migration, which is committed together with the change:

```bash
pnpm payload migrate:create name-of-the-change
```

It compares the code with the last migration and writes two files into `src/migrations`. When it asks whether a column is new or was renamed, answer for the content that is on the live site. Read what it wrote before you commit it. `pnpm verify` says under `schema` when a migration is missing.

From the first deployment on a migration is never changed again, only followed by another. [Back to the version before](#back-to-the-version-before) says why it should only add.

## Commands against the live site

Three commands write into the live database from a machine that is not the host: `pnpm owner:link`, `pnpm load:addresses` and `pnpm load:texts`. Every other one that is given the live address finds the mark of the live site and stops before it changes anything: `pnpm dev`, the tests, `pnpm payload migrate`.

1. Make a fresh copy of the repository in a folder of its own, and run `pnpm install --frozen-lockfile`.
2. Write a file `.env` there with three lines: `DATABASE_URL` and `PAYLOAD_SECRET` from the password manager, and `NEXT_PUBLIC_SITE_URL` as it stands at the host. The link for an account leads to the address in the last one.
3. Run the one command.
4. Delete the folder. The live settings do not stay on the machine.

A session of Claude in the cloud cannot do this by itself, because it reaches no database. It can have the command run on a small machine that the host rents out by the minute (Vercel Sandbox, in Mumbai, for a few cents) and that is thrown away afterwards. That takes a key for the host, and the owner's yes.

## Old addresses

Once, after the pages are in:

```bash
pnpm load:addresses
```

This puts the addresses of the former site (`src/data/oldAddresses.ts`) under **Redirects** in the admin. It can be run again; whatever somebody changed there stays. Each rule rests until the page it leads to is published, and the first screen of the admin lists the ones that still wait. On the day of the move that list must be empty. Marks of a campaign after the question mark (`?utm_source=…`) are kept.

An old address can be typed as people write it: with `é`, with Malayalam letters, with a space, or whole, with the name of the site in front.

`pnpm verify` opens every address that stays and follows every old one to its page.

## Somebody has lost their password

**Forgot password?** on the sign-in page sends a link by mail. It works once, for a day. Whoever asks again gets the same link, after ten minutes at the earliest and then less and less often, so that no stranger can fill a mailbox. When mail is not set up or does not arrive, the owner types in a new password for that person in the admin. For the owner, this command gives a link, as it does for any account that exists:

```bash
pnpm owner:link name@example.com
```

It never changes what that person may do.

**Too many tries.** Five wrong passwords close an account for a quarter of an hour. A phone or computer on which the person has signed in before is let in all the same, because the wrong tries may be a stranger's. The owner can end the wait at once: **Users**, the person, **Force Unlock**. The record of changes notes it.

Wrong codes of the second step count together with wrong passwords. After every five of them in a row the wait for the next one doubles as well, up to sixteen hours, for each device the person has used by itself and for all others together. Whoever comes that far knows the password, so the person should choose a new one. That and **Force Unlock** end the wait.

## Somebody has lost the phone

This is about the second step at sign-in, the code from an app on the phone. The owner switches it on and off under **Site settings**, **Signing in and the record**.

If it is you who cannot get in: nothing is lost. The site goes on, everything in the admin is as you left it, and your password stays. There are four ways back in, the quickest first.

1. **A spare code.** When the second step was set up, ten of them were shown to print or write down. Type one in place of the code from the phone. Each counts once. When you are in, open your account, press **I have a new phone** and type another one, so that the lost phone is signed out.
2. **Another owner.** They open **Users**, your name, and press **The phone is lost**, then **Take it off**.
3. **Nobody else is an owner, and you are still signed in somewhere**, on a computer for example. Set **Ask for a second step** to "Nobody" there and save. Then choose a new password on the page of your account: only that signs you out on the lost phone. When you have a phone again, set the second step back. Everybody then sets it up anew.
4. **Nobody else is an owner, and you are signed in nowhere.** Whoever looks after the site types this on a machine that has the live settings (see [Commands against the live site](#commands-against-the-live-site)), with the address you sign in with:

   ```bash
   pnpm owner:link name@example.com lost-phone
   ```

   It takes the second step off that account, and off no other. It also prints a link for a new password. If you know yours, you do not need the link.

After the second or the fourth way your account is signed out everywhere, on the lost phone too, and its codes count no longer. You sign in with your password, and the site leads you through the set-up on another phone. The record of changes says who took the second step off. After the fourth way it says "system".

**If the set-up itself does not work**, on no phone, and no owner is signed in any more who could choose "Nobody" in the site settings, the same command does that with another word:

```bash
pnpm owner:link name@example.com no-second-step
```

Nobody in the house is asked for a code then, and what everybody has set up is forgotten. The passwords alone let in, as before it was switched on.

**Before you do this for somebody**, call them at a number you know. Whoever has found out a password may write in that person's name and ask for exactly this.

When codes are refused although the phone is there, look at its clock first. A code is made from the time, and when the phone is a minute out none is taken. In its settings the time has to come from the network.

## A new PAYLOAD_SECRET

The keys of the phones lie in the database under a lock that is made from `PAYLOAD_SECRET`. With a new one the site cannot read them any more. It then says so on the page for the code, and lets nobody in who has a second step.

- **Before you change it**, an owner sets **Ask for a second step** to "Nobody", and back again after the change. Everybody sets it up anew at their next sign-in, and deletes the old entry in the app.
- **If it has been changed already**, take the second step off the account of one owner, with the command above. They sign in, set it up on their phone, and take it off everybody else's account under **Users**. The others then set it up anew as well.

## What a deployment does to the database

`pnpm build:deploy` first looks at the settings, the database and the stores, then brings the tables up to date, then builds.

- The live site leaves a mark in its database. A trial version or a laptop that was given the live address finds the mark and stops. Nothing is changed.
- It leaves one in its store too, a small file called `this-is-the-store-of-the-live-site.txt`. A trial version that was given the key of that store is not deployed, and on a laptop the site does not start with it: a photograph deleted there would be gone from the live site. Leave the file where it is.
- The store for papers gets such a file too, in the folder `locked`. Every deployment asks for one there, once with the key and once without. When the store gives it out without the key, or does not answer clearly, the deployment stops. A trial version that was given the key of the live store for papers is not deployed. One that was deployed before the live site was there does not start with it any more, and neither does the site on a laptop.
- At Supabase it shuts the tables to the Data API ([Before the first deployment](#before-the-first-deployment), step 4). If that does not work, its log says so, and the deployment goes on.
- When the tables cannot be brought up to date, the deployment stops and the site that is running stays as it is. Each change of the tables is a step of its own: when a later one fails, the earlier ones stay.
- Before a deployment that changes tables, make a backup with `pg_dump` (see [Backups](#backups)). At Supabase the daily ones come by themselves, and there is no button for one by hand.
- To go back, bring that backup into a new database and give its address to the live site. `pnpm payload migrate:down` is refused at the live database like every other command.
- Only a database on the same machine is altered while developing. Every other one changes by migration.

## The locked store for papers

A signed consent form carries a name, an address and a signature. In the store for photographs whoever has the exact address of a file can open it. So papers lie in a store of their own, which gives out nothing without its key. Staff open them in the admin, where the site looks who is asking.

1. On the page **Storage** of the project: **Create Storage**, **Blob**, access **Private**, region Mumbai. Neither can be changed later.
2. Tick **Add a read-write token env var to this connection**, and type `PAPERS` under **Custom Environment Variable Prefix**, so that this key does not take the name of the first one. Then look under **Settings**, **Environment Variables**: the key has to be called `PAPERS_READ_WRITE_TOKEN`. If it has another name there, copy its value into a setting with this one. The names of these buttons were read in the host's documents, and nobody has pressed them yet.
3. Take the store away from Preview: on its page, under **Projects**, **Update Project Connection**. A trial version gets a private store of its own, or none.
4. Deploy. The deployment stops when this key opens the first store, when the store is not locked, or when a trial version has the store of the live site.

From then on every new paper goes there, whatever its kind, and the admin says so above the list **Documents**.

**Papers from before** stay in the open store until somebody in the house moves them. Nothing is moved by itself. The list **Documents** names them. An editor or the owner opens each one, the signed ones first, and presses **Move it into the locked store**. The site writes the paper into the locked store, reads it there once more, and only then deletes the old file. The record of changes notes it. When the list names none any more, all have been moved.

Whoever loses this key or takes it away cannot open the papers any more, and neither can the site: it says so instead of showing one. They are still there. A new key of the same store goes into the same setting.

When the site says that a paper is not in the file store any more, look first whether the key belongs to the right store. If it does, the file is gone, and comes back from the copy the house keeps (see [Backups](#backups)).

## When something breaks

**`/health`** answers 200 when the site can do its work and 503 when it cannot, with one word for each part. Let a service outside look at it every five minutes and tell a person. The host cannot report that it is down itself.

| It says | What it means | What to do |
|---|---|---|
| `database: down` | The database does not answer. Nothing is known about the other parts then, so they are not named | Look at the project at the database host. What visitors see stands below |
| `database: read-only` | The database can be read and takes nothing new: no request, no change, no sign-in | At Supabase this happens by itself when the disk is 95% full. Make the disk larger there |
| `signIn: down` | Within the last hour somebody could not sign in through a fault of the site | Look at the faults on the first screen of the admin, or in the host's log |
| `requests: lost` | Within the last hour a visitor's request could not be stored. The visitor was asked to call | The same |
| `mail: stuck` | The mail about a new request is more than an hour late | Look at the mail server and its five settings. The requests stand in the admin |
| `photographs: down` | The newest photograph that visitors may see is not given out | Look at the store at the host, and at `BLOB_READ_WRITE_TOKEN` |
| `timed: late` | The host has stopped its timed calls, or something planned is more than an hour late. It notices a missing call after an hour, one for the gold rate or the nightly round after 26 hours | At the host, **Observability**, **Schedules**, **Cron Jobs**: do the three calls of `vercel.json` stand there, and are they switched on? **View Logs** shows what became of each |

- **The first screen of the admin** shows the owner the faults the site noted, how often each came and on which page, without anything a visitor typed. The last figure of a fault's kind is the number to look for in the host's log. The host keeps its log for 30 days as long as **Observability Plus** is on, which it is from the start in a new team, and for one day without it ([Vercel](https://vercel.com/docs/observability/observability-plus)). It holds nothing that a visitor has written. Its list of calls keeps whole addresses, so a name that somebody looked for in a list of the admin stands in it for as long. What is typed under **Look for a person** does not. The database has a log of its own: if somebody switches on there that slow questions are written down (`log_min_duration_statement`), names and numbers stand in it, also those that were looked for. The first screen also shows plans that did not happen and requests whose mail did not go out.
- **The database is gone, or says nothing:** pages that were built stay. All others say after ten seconds at the latest that the fault is ours, and give the numbers of the boutiques. A request that cannot be stored is not thanked for. When the database is back the site recovers without a restart.
- **Work that was cut off.** The host ends every call after five minutes. A plan or a mail that was cut off in the middle is taken up again a quarter of an hour later. After the fifth time it is given up, and the first screen of the admin says so.
- **A photograph that must not be seen any more** is taken off in the admin (**Take it off the site**). The site then tells the host to throw away the sizes it has made of it. If the first screen of the admin says that this did not work, remove them by hand: in the host's project open **CDN**, then **Caches**, press **Purge**, choose **Delete** and **Source Image**, and enter the address `/api/media/file/` with the file's name as the admin shows it (a space is written `%20`). After the first deployment, try once whether it works: open a photograph on a page, copy the address of the picture (it begins with `/_next/image`), take it off, and open that address again. It must not show anything.
- Every night, ten minutes past midnight in India, the host calls `/housekeeping`. All pages are made new, so that nothing that follows the calendar stays behind on a page that is seldom opened, and photographs whose right has ended are forgotten. What has lain in the trash for thirty days is deleted for good, and so are lines of the record of changes that are older than the owner has set. Requests that are not used any more are deleted for good on the day staff have set. One that cannot be deleted is tried again every night. The log says its number, and after two days the first screen of the admin says so too. Then the file store is asked again to delete what it did not delete before, and what a browser sent without a form that was ever saved goes after a day. As long as something could not be deleted, it stands on the first screen of the admin.
- Nothing is saved, and nobody is signed in, without the line in the record of changes. When it cannot be written, the person is told that nothing was saved, and **Look for a person** does not look. Only that a request was opened, or the list of them, is written after the answer has gone, because a request must be readable whatever happens. If that line cannot be written, the host's log says so.
- **Look for a person could not be finished:** it reads every word of every list, with one question to the database after the other, and one of them took longer than five seconds or was not answered. The host's log then has the line "A look for a person could not be finished", with the code of the fault and without what was typed. Try again when there is less to do. Nothing is wrong with the entries.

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

**A version that waits to go live** is checked in the same way, as soon as the host has built it ([Every later deployment](#every-later-deployment)). Any other version can be checked by hand: **Run workflow**, with its address, `https://….vercel.app`. The result stands in the summary of that run alone, never in the admin. In the project folder it is `pnpm verify --url https://….vercel.app`, with the secret of step 3 in `VERCEL_AUTOMATION_BYPASS_SECRET`. The check wants such an address to keep search engines away, and says so when it does not.

One page of every kind is measured for speed each night, and at least two others; the others take turns. With all seven parts of the necklace the home page may get 96 of 100 for accessibility there, because of `target-size`: at some window heights the bar at the foot of a phone covers a part of one row. The row scrolls free, the check asks for 95, and nothing has to be repaired.

**Rehearsed on 26 December 2026** on GitHub's machines, with the steps of `live.yml` as they are written, against a filled test site behind https that stood in for the live one. A night takes about half an hour. With every photograph in its place it passed. With one photograph gone from the store it failed, named the photograph and the page it stands on, and the site wrote one mail to whoever looks after it, "Check of the website: 1 check failed". With the photograph back it passed, and a second mail said "Check of the website: everything is right again". A photograph that the store still knows and does not give out is noticed as well. The check of a version that waits behind the lock was refused without the key, with the sentence that says where the key belongs, and passed with it. What is left to try is the same at the host itself.

**What the checks cost.** Nothing, as long as the repository is public. In a private one GitHub counts the time of its machines, and the free plan includes US$12 a month ([GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions), read on 26 December 2026). A night costs about US$0.18, the check of a version that waits as much again, and the complete check of a change US$0.34. So every night and some twelve changes a month are free. When the free part is used up and no way to pay is entered, GitHub runs nothing until the next month begins: no night, and a version that waits for its check waits on. So whoever makes the repository private enters a way to pay there, and a budget that keeps it small: **Settings** of the account that owns the repository, **Billing and licensing**, **Budgets and alerts**, **New budget**, for the product Actions, US$10 a month, with the box for alerts ([GitHub](https://docs.github.com/en/billing/how-tos/set-up-budgets)).

## Once a month: the packages

The site stands on the work of others: Next.js, Payload, React, sharp and a few tools. Weaknesses are found in them now and then, and mended in a newer version. Every version is written out in `package.json`, so nothing changes by itself, and somebody has to look.

1. `pnpm audit` names the known weaknesses. One in something that visitors or staff use is mended within days; one in a tool that runs only on a developer's machine can wait for the next quiet week. On 26 December 2026 it named one of the second kind, an old esbuild inside a tool of Payload's.
2. `pnpm outdated` names what is newer. Read what its makers say has changed. Take nothing that is less than a week old, unless it mends a weakness.
3. What belongs together is raised together: `payload` and everything beginning with `@payloadcms/`, `next` and `eslint-config-next`, `react` and `react-dom`. Payload says which versions of Next.js it works with.
4. Run `pnpm install`, then `pnpm verify`, and look at every picture that differs. After a new Payload go through the admin once on a phone as well: this site leans on some of its inner workings, and a few of its repairs may no longer be needed. The comments in `src/hooks` and `src/components/admin` say where.
5. From there on it is a deployment like any other ([Every later deployment](#every-later-deployment)).

The version of Node stands in `.nvmrc` and in `package.json`. The host takes it from there, and a deployment with another one stops.

## Back to the version before

When a deployment has broken something, go back first and look for the reason afterwards.

1. On the host's project page, on the tile of the live deployment: **Instant Rollback**, choose the last good one, confirm. It takes a few seconds. Never choose one from before the change of the domain (see [Moving the domain](#moving-the-domain)).
2. Look at `/health`, the home page and a piece.
3. The database is not turned back. Texts and photographs that were changed since stay changed. The settings and the timed calls are those of the older deployment.
4. New versions do not go live by themselves any more, whatever their checks say. When the repair is deployed and both checks have passed, press **Manage** on the same tile and choose it. From then on they do again.

This works because a new version only ever *adds* to the tables. What is no longer used is taken out of the tables one version later, when nobody will go back any more, and not on the same day ([Pages that are open during a deployment](#pages-that-are-open-during-a-deployment)). A migration that removes or renames something in use has to wait for that.

## Backups

The database host makes one every day on its paid plan and keeps seven of them. Photographs, films and papers are in none, and nobody else keeps a copy of them. Make both yourself before the move, and the one of the database before every deployment that changes tables.

**The database.** On a computer with `pg_dump`, which has to be at least as new as the database. The address is `BACKUP_ADDRESS` from step 5 of [Before the first deployment](#before-the-first-deployment). This line waits until you have pasted it and pressed Enter, and shows nothing of it:

```bash
read -rs BACKUP_ADDRESS
```

Then, in the same window:

```bash
pg_dump --format=custom --schema=public --no-owner --no-privileges "$BACKUP_ADDRESS" --file ../kirthi-backup.dump
```

`--schema=public` takes the tables of the site alone. The database host keeps parts of its own beside them, and every new database there has those already.

**The files.** These lines take the keys of the two stores in the same way, the values of `BLOB_READ_WRITE_TOKEN` and `PAPERS_READ_WRITE_TOKEN`:

```bash
read -rs BLOB_READ_WRITE_TOKEN && export BLOB_READ_WRITE_TOKEN
read -rs PAPERS_READ_WRITE_TOKEN && export PAPERS_READ_WRITE_TOKEN
```

Then, in the same window:

```bash
pnpm keep:files ../kirthi-files
```

This fetches every photograph, film and paper from both stores into that folder, and the next time only what is new. It names what a store no longer has. Without the second key the copy lacks what lies in the locked store, and the command says so. Close the window when you are done, and the keys are gone from the machine.

Both hold names and telephone numbers of customers, and their papers. Keep them where the house keeps such things, never in this repository, and delete them when they are no longer needed. What somebody has asked the house to delete has to go there too. The files are those of the site, not of the camera: the site makes a version of its own from every photograph, and one that was exchanged is gone. The house has to keep its originals itself.

**Bringing them back.** Never over the live database, always into a new, empty one beside it, with its Data API switched off. `read -rs NEW_ADDRESS` takes its address, which has the same form as the one above. Then:

```bash
pg_restore --schema=public --no-owner --no-privileges --exit-on-error --dbname "$NEW_ADDRESS" ../kirthi-backup.dump
```

Give the pooled address of the new database to the live site as `DATABASE_URL`, and deploy. The old database stays untouched until everybody is content. What came in after the backup stands only there.

**Who can sign in is then what it was on the day of the backup.** Somebody who has left since has an account again, and the old password of whoever changed theirs is the right one again. A lost phone that was taken off counts again, and so does a spare code that was used. A phone that was set up after the backup does not count: [Somebody has lost the phone](#somebody-has-lost-the-phone) says how its owner gets in. So the first thing an owner does on the new database, before the others sign in:

1. Under **Users**, delete whoever has left, and type a new password for whoever has changed theirs because somebody else knew it.
2. If the site asks for a second step: under **Site settings**, **Signing in and the record**, set **Ask for a second step** to "Nobody", save, and then back to what it was. Everybody sets it up anew at their next sign-in, and deletes the old entry in the app.
3. Delete the requests once more that somebody had asked the house to delete. Those that were marked before the backup and whose day has come go by themselves in the next night.
4. Look at the list **Documents**. Papers that were moved into the locked store since the backup are named there as lying in the open one, where their files are gone. Bring the files back as below, and move these papers once more.

When files are missing in a store, `pnpm bring:files ../kirthi-files` puts back those that the database names, each into the store it belongs in, and overwrites nothing. It needs the keys of both stores as above, and in the same window the address of the database that the live site uses:

```bash
read -rs DATABASE_URL && export DATABASE_URL
```

**A database for trial versions.** A new, empty one is enough: the first trial version makes its tables. To see the pieces and pages of the live site there, bring a backup into it as above, and then take every person out of it. The site's own commands need the longer ending:

```bash
COPY_DATABASE_URL="$NEW_ADDRESS&uselibpqcompat=true" pnpm clean:copy
```

This takes out the requests, the accounts with the keys of their phones, the record of changes, and every paper, story, commission, testimonial and photograph that visitors do not see. The live database is refused, and until the copy has been cleaned no trial version may use it. Always make such a copy with `pg_dump`. One that the database host makes by itself, by restoring into a new project, cannot be told from the live database and is refused like it.

Then, for Preview alone: its pooled address as `DATABASE_URL`, a `PAYLOAD_SECRET` of its own, stores of its own or none, and no mail server, so that a trial writes to nobody. `pnpm owner:link` makes the first account there. It takes the same three lines in `.env` as for the live site, but those of the trial version. If the live site asks for a second step, the copy does too. In the app it has a name of its own, "Kirthi admin trial".

The host makes its timed calls to the live site alone. So nothing is published at a set time on a trial version, and after a day `/health` says `timed: late` there. That is no fault.

**Rehearsed** on 25 December 2026 on a computer, with a small database that held parts of its own like one at Supabase: backup, bringing it back, the same content in every table, the trial version refused until the copy was cleaned. The files the same way, against stand-ins for the two stores. Before the launch, do all of it once at the two hosts with a third database, and delete that one afterwards.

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
