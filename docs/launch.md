# From today to one month after the launch

This paper says what has to happen before the new site opens and in the month after, in which order, and who does it.

Written on 25 December 2026. The new site is built and tested, but not hosted. There is no hosting account yet and no day for the launch. So the list counts from **the day of the change**: the day on which kirthidiamonds.com begins to show the new site.

Tick a box when somebody has seen the result. How things are done stands in `docs/runbook.md` and in three papers on one subject each: `docs/mail.md`, `docs/listings.md` and `docs/personal-data.md`. While the repository is public, `docs/personal-data.md` and `docs/questions.md` are only short notes in it, and the full papers lie outside it. Numbers such as A13 belong to `docs/decisions-needed.md`. The owner's steps are marked **the owner**, most of them in Parts 1 and 3. The owner can skip the rest. Parts 1 to 3 take as long as the answers, texts and photographs take. Part 4 needs a week, Part 5 a free day, Part 6 about five weeks.

| Word | Meaning here |
|---|---|
| Host | The company whose computers run the site: Vercel, in Mumbai |
| Deployment | A version of the site, put on the host |
| Records | The entries of a domain that say where its website and its mail are |
| Admin | The part of the site where the house writes and uploads |
| The check | The command `pnpm verify`. It opens every page and writes a report |

**The three gates.** Only the owner can pass them.

| Gate | What it asks | On 25 December 2026 |
|---|---|---|
| 1 | The owner chooses the design | Passed on 2 December (`docs/decisions.md`). The motion is a later choice and holds back no gate |
| 2 | The owner uploads real photographs and edits a page on their phone, without help | Put off on 2 December, because it needs the hosted admin. Comes in Part 3 |
| 3 | The owner looks at the site on their own phone, with the report of the check | Not reached. Comes at the end of Part 3 |

## 1. Before anything is hosted

**The owner**, in any order, from 1 January 2027:

- [ ] Name the person who looks after the site from January on, and somebody who can stand in. They need to know Next.js, Postgres and the records of a domain. Until there is a name, only the owner's steps can be done.
- [ ] Answer `docs/questions.md`, beginning with the first part. It gathers every open question from all the papers, each to be answered in one line.
- [ ] Look at the three versions of the motion on your phone, once whoever looks after the site has sent the link. Choose one, or none.
- [ ] Decide whether the site opens before pieces can be bought online. **Recommended: yes.** Nothing about buying is built yet, and requests, calls and visits work without it. If yes: the terms are written for a site that does not sell. If no: the launch waits until buying is built and tested, the Razorpay account is ready and the accountant has said yes. Those steps are not in this list.
- [ ] Make the account at Vercel. Choose "Continue with Email", with an address that was never used at Vercel. Then open the team menu at the top left, create a team, name it Kirthi Diamond Jewellery and choose the Pro plan. Under Settings, Authentication, connect the GitHub account that holds the site ([how](https://vercel.com/docs/accounts)). The first 14 days can be free, once; add a way to pay before they end ([trial](https://vercel.com/docs/plans/pro-plan/trials)). The free plan will not do: it is not for business ([terms](https://vercel.com/legal/terms)), and it makes timed calls only once a day ([timed calls](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)), while the gold rate is read every hour.
- [ ] Say yes to the monthly costs, from **US$75** before tax with one person who looks after the site. Sending mail and longer logs cost extra (`docs/mail.md`, `docs/personal-data.md`).
   - Vercel US$40: US$20 with the owner's seat, and US$20 for each further person who may deploy ([Vercel](https://vercel.com/docs/plans/pro-plan)).
   - Database at Supabase from US$35: US$25 for the plan, and from US$10 for a second database, for previews, the trial versions of the site ([Supabase](https://supabase.com/pricing)). That one can wait. Both are free until Part 2, step 12.
- [ ] Make the GitHub repository private, as decided on 2 December: open it on GitHub, Settings, at the bottom "Danger Zone", "Change visibility", private, and confirm ([how](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)). Until then the house's photographs and films stay out of it. From then on GitHub counts the time of the checks. Enter a way to pay there and a budget of US$10 a month on the same day, or the checks stop when the free part of a month is used up (`docs/runbook.md`, "The nightly check"). Never connect Google AI Studio to this repository: it has replaced the old one wholesale in the past.
- [ ] Find out who holds the logins for the domain, its records, the mail and today's website, and until when the domain is paid. Keep names and numbers in the house, not in the repository. Without the login for the records there is no change.
- [ ] Send the message in `docs/mail.md` to the company that carries the house's mail.
- [ ] Set up Google Search Console and export the pages Google knows (`docs/listings.md`, part 2). Our list of old addresses is completed from it.
- [ ] Start the two Google Business Profiles, then Bing Places and Apple Business (`docs/listings.md`, parts 3, 5 and 6). They need not wait for the launch, because the two addresses in them stay the same, and a new profile can take 30 days to show everywhere.
- [ ] Hand over the photographs and films. They go into the house's Google Drive folder (`docs/decisions.md`, line 58). A list of 27 pictures says what is needed. The first ten matter most.
- [ ] Take the five decisions that `docs/personal-data.md` names under "Before the site opens". The contact person named there also stands at the foot of every mail, as the contact for complaints, unless you name another. You type the name into the admin in Part 2, step 9.
- [ ] Read the drafts of the texts, and answer the short questions about them on the page "Kirthi: your list". The first twelve matter most. Gaps in the drafts stand in square brackets, such as [landmark]. Have the accountant or lawyer read the terms, privacy, the exchange policy and the words about tax.

**Where the drafts are.** The texts of 15 pages, five policies and 10 articles, the questions, the list of pictures and the plan for online buying are not in the repository, because it is public and the texts are not approved. On 25 December they stand on two private pages that only the owner can open: "Kirthi: your list", to read and answer, and "Kirthi: working papers", with the files for whoever looks after the site. Before 1 January a copy of the files goes into the house's Drive folder. Its name there: ____________

**Whoever looks after the site:**

- [ ] Bring everything to the branch `main`. On GitHub `main` holds only the first documents. The site is in `phase-4-templates` (looked up on 25 December; look again). Get a check without a failure, take the sentence on the branch out of `README.md`, and only then merge into `main`.
   - The host puts live whatever reaches `main` ([Vercel](https://vercel.com/docs/git)).
   - Look at the check before every merge: in a private repository GitHub's free plan cannot hold back an unchecked version ([GitHub](https://docs.github.com/en/get-started/learning-about-github/githubs-plans)). In the first week after the opening the host is set to do that.
- [ ] Delete the branches on GitHub whose names begin with `wip/`. They were safety copies and trial runs of the check while the site was built, and everything of worth in them is in `phase-4-templates`. On GitHub: Branches, then the bin beside each name.
- [ ] Get a complete run of the check on GitHub without a failure for the state that is to go live. The last such run was on 26 December: 39 passed, none failed, 3 waiting for real photographs and for the finished home page.
- [ ] Look through "Where the site departs from this today" in `DESIGN.md`. What kept people from using the site well was repaired on 25 December: the two keyboard rings, borders of fields, the hint in the picture viewer, buttons in a "Deep" section, loops that could not be paused, captions of films, closing the enquiry panel. What stands there now can wait.
- [ ] Build the chosen motion into the real site and run the check. If it is not ready, or the photograph of the necklace is missing, the site can open with the home page as it is now, a headline and a list. The owner says whether it may (`docs/questions.md`).
- [ ] Build what `docs/personal-data.md` lists as needed by the opening: the sentence under the request form, the contact person's details, logs that last longer than a day.
- [ ] Try the check of a hosted site on the first one (Part 3). It is written, together with the nightly check, and both were rehearsed on GitHub's machines against a test site behind https and behind a lock like the host's; at the host itself nobody could try them yet.
- [ ] Build the two-step sign-in for the admin, if the owner wants it (A13; recommended: yes). It has to be there before Part 3, because from Part 2 on anybody who knows the address can open the sign-in page.

## 2. Hosting

By whoever looks after the site, unless the owner is named.

1. [ ] **The owner** invites whoever looks after the site into the team. With a private repository only members can deploy ([Vercel](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)). Both set up an authenticator app, which Vercel asks of everybody by 20 January 2027 ([Vercel](https://vercel.com/docs/two-factor-authentication)), and keep the recovery codes.
2. [ ] Three settings of the team, so that nothing is bought or paused unnoticed:
   - Members: "Automatically add private repository committers as Developers" off ([Vercel](https://vercel.com/docs/plans/pro-plan)).
   - Billing, Spend Management: a budget that warns, with "Pause production deployments" off. A pause takes the site down ([Vercel](https://vercel.com/docs/spend-management)).
   - Billing, "Observability Plus": on by itself in a new team, at US$1.20 for a million events, and every file that is sent counts as one ([Vercel](https://vercel.com/docs/observability/observability-plus)). Leave it on for the first months. It keeps the host's log for 30 days instead of one, and ten thousand visits should cost one or two US dollars.
3. [ ] Make the project from the GitHub repository. Type in no build command and choose no version of Node.js: both stand in the code, and what stands there counts ([Vercel](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)). The first attempt stops and names the settings that are missing. That is meant to be.
4. [ ] Make the database from the project's Storage page: Supabase, in Mumbai, for Production alone, which is the host's word for the live site. The region cannot be changed later ([Supabase](https://supabase.com/docs/guides/platform/regions)).
   - Switch off its Data API, a second way into the data, before any content goes in: at Supabase, Integrations, Data API, "Enable Data API" ([how](https://supabase.com/docs/guides/api/securing-your-api)).
   - Type in `DATABASE_URL` by hand. The connection brings settings with other names ([names](https://supabase.com/docs/guides/integrations/vercel-marketplace)), which the site does not read.
   - Supabase shows two addresses for it under "Connect" ([addresses](https://supabase.com/docs/guides/database/connecting-to-postgres)). The site gets the "Transaction pooler", port 6543, with the ending `?sslmode=require&uselibpqcompat=true`. The tools for backups get the "Session pooler", port 5432, with the ending `?sslmode=require`, because they refuse the longer one. Without such an ending the site is not deployed. All this was tried on a computer, not at Supabase. Try it while the database is empty, and write the result into the runbook.
   - Previews, the trial versions of the site, can wait. One that is given the live database is not deployed. When they are wanted, they get a database and a `PAYLOAD_SECRET` of their own, and no mail server (runbook, "Backups").
5. [ ] Make the picture storage on the same page: Blob, in Mumbai, access "Public", the only kind the site can use today. Tick "Add a read-write token env var to this connection" ([how](https://vercel.com/docs/vercel-blob/server-upload)). The host connects a new store to previews as well. Take that away on the page of the store, under Projects, "Update Project Connection". A preview with this key is not deployed, because it could delete live photographs. It gets a store of its own, or none. Signed consent forms should wait for a closed store, which is planned and not built.
6. [ ] Type in the settings (runbook, "Settings on the host"). The live site is not deployed without `DATABASE_URL`, `PAYLOAD_SECRET`, `NEXT_PUBLIC_SITE_URL`, `BLOB_READ_WRITE_TOKEN` and `CRON_SECRET`. Until the day of the change:
   - `NEXT_PUBLIC_SITE_URL` is the host's own address, `https://<project>.vercel.app`. As long as it is, every page tells search engines to stay away.
   - `INDEXNOW_KEY` stays empty.
   - `NEW_DATABASE` is `yes` for the first deployment alone. Without it the site refuses an empty database, because that usually means a wrong address.
   - `VERCEL_AUTOMATION_BYPASS_SECRET` is not typed in here. The host sets it once there is a secret under Settings, Deployment Protection, "Protection Bypass for Automation". Make one: previews, the check of a locked version (Part 3) and the nightly check (Part 6) need it.
   - Keep a copy of `DATABASE_URL`, `PAYLOAD_SECRET` and `BLOB_READ_WRITE_TOKEN` in a password manager. The host never shows a "Secret" again ([Vercel](https://vercel.com/docs/environment-variables/sensitive-environment-variables)).
7. [ ] Deploy, then take `NEW_DATABASE` away again (runbook, "The first deployment"). Then look:
   - The test of the Data API in the runbook answers with an error, not with a list, and not with an empty one either.
   - `/health` says "ok" for every part. Look again two days later: only after 26 hours has it noticed every timed call that does not come.
   - Observability, Schedules, Cron Jobs lists the three timed calls that stand in `vercel.json` ([Vercel](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)).
   - The admin shows a gold rate. It is read every hour from 8:45 to 18:45, India time.
   - On the next morning, open the host's log. The call to `/housekeeping`, ten minutes past midnight in India, must have answered 200. If it does not, `/health` says `timed: late` after 26 hours.
8. [ ] Make the owner's account (same section, and "Commands against the live site") and send the link to the owner alone. **The owner** opens it on their phone within a day and chooses a long password. Then they add everybody else in the admin under Settings, Users, each with a role and a password of at least 12 characters without the word Kirthi. Only the role "Owner: everything" sees the faults that the site notes, which Part 6 asks for.
9. [ ] Load the drafts from the files that Part 1 names under "Where the drafts are", as the runbook says under "Commands against the live site": `pnpm load:texts <folder>` only looks, and says what it would do; `pnpm load:texts <folder> write` puts the texts into the admin, unpublished. It can be run again and leaves alone what somebody has changed.

   - Add the photographs, each under the file name that the command gives after "Not in the library yet". Fill in "Alt text", "Provenance", "Photographer or source" and "Date made", and for a film its "Poster frame": without them the page cannot be published. Then run the command once more with `write`, before anybody changes a text: it puts them into their places.
   - The home page has no drafts, so its words are typed in by hand. Until then it shows those the site was built with, the year 2006 among them, which is not confirmed (B7). The people of the house are entered by hand too, under People. An article still needs an author, who is first entered under Authors, and a day under "Updated on", a policy a day under "Last reviewed".
   - The questions and answers are entries of their own. A page leaves out those that are still drafts, and nobody is told. So **the owner** publishes them first, by ticking them in the list "Questions and answers" and pressing the button above it.
   - **The owner** looks at each page and publishes it, the two boutiques first: their telephone numbers stand on every page. The one with the lower number under "Sort order" comes first there. In the drafts that is Kochi. A text that still has a gap in square brackets cannot be published; the admin names the gap.
   - **The owner** goes through Facts under Settings. What stands there counts at once, the year 2006 too. They also fill in "Who answers complaints" in Site settings. It stands at the foot of every mail, with the name, the boutiques and the e-mail address of the house.
   - When the boutiques are published, deploy once more. The page that visitors see when the site has a fault holds their numbers as they were at the last deployment.
10. [ ] Load the old addresses (runbook, "Old addresses"). Under Navigation, "Menu" holds the seven parts of the house from the start, and "Footer links" only Contact. Add the page "Policies" to "Footer links": nothing else leads to it or to the four pages it names, and a page that nothing links to fails the check.
11. [ ] **The owner** opens the account for sending mail now, not earlier: its free month begins with the sign-up. Allow a week, then do the test together (`docs/mail.md`).
12. [ ] Move the database to the paid plan, before the first customer writes. The free one has no backups, stops after a week without use, and allows two databases ([Supabase](https://supabase.com/pricing)). The next step needs one more for a short time.
13. [ ] Rehearse three things on the hosted site, as the runbook describes them: the two backups, of the database and of the files, and bringing them back ("Backups"), the way back to the version before ("Back to the version before"), and a photograph that has to disappear ("When something breaks"). Bring the backup back into a database of its own, made for this, and delete that one afterwards.
14. [ ] Let a service outside look at `/health` every five minutes and tell a person. Proposed: [UptimeRobot](https://uptimerobot.com/pricing/), whose free plan allows business use and writes to an app on the phone and by mail. One that writes on WhatsApp costs US$9 a month ([Pulsetic](https://pulsetic.com/pricing/)). **The owner** says who gets the message.

## 3. The candidate

The candidate is the complete new site at the project's own address, `https://<project>.vercel.app`, with the real texts and photographs. Whoever has this address can open it; search engines are told to stay away. The host locks the addresses of single deployments ([Vercel](https://vercel.com/docs/deployment-protection)), so do not send those.

| Who | Looks at |
|---|---|
| **The owner** | Every page on their own phone, and how fast it opens (A17); the report of the check |
| Each boutique | Its own page: address, hours, telephone, WhatsApp |
| Accountant or lawyer | Terms, exchange and returns, privacy, the words about GST |
| Whoever looks after the site | The check; the mail; "Old addresses that lead nowhere yet" in the admin |

**The check.** In the project folder: `pnpm verify --url https://<project>.vercel.app`. The report is `verify-report/index.html`. An address of the host is known to be a candidate: the check then wants every page to keep search engines away, and does not ask for the address with www. A single deployment, which the host locks, opens with the secret named in the runbook under "The nightly check".

`legacy-urls` stays red until all 28 addresses that stay are published and the old ones are loaded. That red is right. Everything else that is red is a fault: repair it and run the check again. `e2e-webkit`, the iPhone's browser, says "not run" where that browser is not installed; then somebody opens the site on an iPhone. The check sends no request and does not judge the look. People do both.

**The owner's four tasks**, alone, on their own phone:

- [ ] Change a text.
- [ ] Replace the large picture at the top of The Heritage (Pages, The Heritage, "Content", the first section). Not on the home page: its picture box has no effect yet.
- [ ] Add a piece.
- [ ] Publish an article in the Journal.

Before the test, whoever looks after the site makes sure that The Heritage begins with a section that has a picture. During it they only note where the owner got stuck. That is repaired, and the task is tried again.

- [ ] **Gate 2.** The owner's word and the date: ____________
- [ ] **Gate 3.** The owner's word and the date: ____________

Part 4 begins after both.

## 4. The week before the change

**What happens to the mail.** Mail follows the MX records, not the address of the website. Adding the domain at Vercel moves no records and changes nothing about mail ([Vercel](https://vercel.com/docs/domains/managing-dns-records)). Only the website's entries change: those of the domain itself and of `www`. The nameservers, which keep the records, stay where they are. If they moved, every record would have to be copied first, or mail would stop.

**The owner** chooses the day: a working day early in the week, from the morning on, in a quiet time of the year. A time with fewer visitors is also Google's advice ([Google](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)).

**Whoever looks after the site** does the rest. The file and the two tables of this part stay in the house. They do not go into the repository. Seven days before:

1. [ ] Save all records as a file. At Cloudflare: DNS, Records, Import and Export, Export ([how](https://developers.cloudflare.com/dns/manage-dns-records/how-to/import-and-export/)). Then fill in this table from the login itself. A look-up from outside shows Cloudflare's addresses while its proxy is on.

   | Record | Value today | On the day |
   |---|---|---|
   | A of kirthidiamonds.com | | changes |
   | AAAA of kirthidiamonds.com | | is deleted: Vercel has no IPv6 ([Vercel](https://vercel.com/docs/domains/managing-dns-records)) |
   | `www`, A or CNAME | | changes |
   | Cloudflare's proxy, on or off | | off for these |
   | MX: where mail arrives | | stays |
   | TXT and CNAME for mail: SPF, DKIM, DMARC (see `docs/mail.md`) | | stay |
   | TXT of Google, Bing and others | | stay |
   | CAA: who may make certificates, if there is one | | must allow letsencrypt.org, better also pki.goog and sectigo.com ([Vercel](https://vercel.com/docs/domains/troubleshooting)) |
   | Every other line | | stays |

2. [ ] Look for a trap: an MX that points to kirthidiamonds.com itself, or an `a` in the SPF line. Then the mail hangs on the address that changes. Ask the mail company first.
3. [ ] Shorten the time to live of the website's entries. That is how long other computers remember them. A few hours now ([Google](https://developers.google.com/search/docs/crawling-indexing/site-move-no-url-changes)), 60 seconds the day before ([Vercel](https://vercel.com/docs/domains/working-with-dns)). Behind Cloudflare's proxy it is always five minutes ([Cloudflare](https://developers.cloudflare.com/dns/manage-dns-records/reference/ttl/)), and nothing has to be done.
4. [ ] At the host: Settings, Domains, Add Existing, for `kirthidiamonds.com` and for `www.kirthidiamonds.com` ([how](https://vercel.com/docs/domains/working-with-domains/add-a-domain)). Visitors notice nothing.
   - Set no "Redirect to" on either, although the host recommends one towards www ([Vercel](https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting)). The site itself sends www to the plain address. Both together would send visitors round in circles.
   - Write down the two values shown there. A: ____________ CNAME: ____________
5. [ ] Have the certificate made beforehand, so that no browser warns on the day ([how](https://vercel.com/docs/domains/pre-generating-ssl-certs)).
   - `vercel certs issue kirthidiamonds.com www.kirthidiamonds.com --challenge-only` names the TXT records to enter.
   - The same line without `--challenge-only` makes the certificate.
   - The test: `curl -I https://kirthidiamonds.com --resolve kirthidiamonds.com:443:<A value>` answers without an error.
6. [ ] See that Search Console knows the house by a TXT record (`docs/listings.md`, part 2). A proof in the pages of the old site is lost with them ([Google](https://support.google.com/webmasters/answer/9008080)).

The day before:

7. [ ] "Old addresses that lead nowhere yet" is gone from the first page of the admin, and `legacy-urls` is green.
8. [ ] The old site is left as it is and stays running. It is the way back.
9. [ ] In the evening everybody stops writing in the admin. Then make both backups, of the database and of the files (runbook, "Backups"), the first with the address for backups from Part 2, step 4.
10. [ ] Everybody here can be reached all day:

    | Who | Name and number |
    |---|---|
    | The owner | |
    | Whoever looks after the site | |
    | Login for the records | |
    | Login for the mail | |
    | Login for the old site | |
    | Both boutiques | |

11. [ ] The page "The day something has leaked" (`docs/personal-data.md`, part 4) is filled in on paper and lies in both boutiques.

## 5. The hour of the change

By whoever looks after the site, unless the owner is named. Until step 3 visitors notice nothing.

1. [ ] **The owner** says yes, on the day itself. Everybody in the table answers.
2. [ ] At the host, set `NEXT_PUBLIC_SITE_URL` to `https://kirthidiamonds.com`, type in `INDEXNOW_KEY`, and deploy again without the build cache. Until step 4 the admin is opened at the host's address. Whoever runs `pnpm owner:link` from now on writes the new address into the file `.env` for it (runbook, "Commands against the live site").
   - Look: the test of Part 4 answers 200, and no line says `x-robots-tag`.
   - If not: put the setting back, deploy, and stop for today.
3. [ ] Change the records. A gets the host's value, AAAA is deleted, `www` gets the host's CNAME. At Cloudflare both are "DNS only" ([Vercel](https://vercel.com/docs/security/reverse-proxy)). Touch nothing else.
   - Look: `dig A kirthidiamonds.com +short` gives the new value alone. `dig MX kirthidiamonds.com +short` gives what the table says.
   - If MX differs: put it right at once.
4. [ ] After five minutes, open https://kirthidiamonds.com on a phone, on mobile data.
   - Look: the new home page, and no warning.
   - If the old page still shows: wait. If the browser warns: `vercel certs list` shows whether the certificate is there.
5. [ ] `curl -I https://kirthidiamonds.com`, and the same with www.
   - Look: no `noindex`, and `strict-transport-security: max-age=86400`, which is one day. The figure 63072000 would be the host's own, two years ([Vercel](https://vercel.com/docs/cdn-security/encryption)): repair it the same day.
   - If `noindex` shows: step 2 did not reach this deployment. Deploy again. Google drops pages that say it ([Google](https://developers.google.com/search/docs/crawling-indexing/block-indexing)).
6. [ ] Open `http://kirthidiamonds.com`, `https://www.kirthidiamonds.com` and three old addresses.
   - Look: the first two end at `https://kirthidiamonds.com`. `/portfolio` ends at `/heritage`, `/terms-conditions` at `/terms`, `/shop/contact-us` at `/contact`.
7. [ ] **The owner** signs in at kirthidiamonds.com/admin. Everybody has to sign in anew.
8. [ ] Send a request to each boutique from a phone, with different words. The very same request twice within ten minutes counts as one.
   - Look: both stand in the admin, and both mails arrive. Then **the owner** deletes them.
   - If one is not stored: repair it within the hour, or go back. If only the mail is missing, the request is safe; see `docs/mail.md`, "The test".
9. [ ] **The owner** writes from another mail account to the house's address, and answers.
   - If one of the two does not arrive: compare MX and TXT with the table.
10. [ ] `pnpm verify --url https://kirthidiamonds.com`. Read every red line. Let the service outside look at the new address.
11. [ ] Deploy once more, so that there is a right version to go back to.
12. [ ] **The owner** gives the all-clear. Writing may go on.

**When to go back.** One hour after step 3 one of these is still true: the home page or a piece does not open, a browser warns, requests are not stored, pages say `noindex`. Everything else is repaired on the new site.

**How to go back**

1. Put the old A, AAAA and `www` back from the table, with the proxy as it was. The old site is still running, and most visitors see it again after about five minutes ([Vercel](https://vercel.com/docs/domains/pre-generating-ssl-certs)).
2. Set `NEXT_PUBLIC_SITE_URL` to the host's address again, empty `INDEXNOW_KEY`, and deploy. Then search engines stay away, and the links in the site's mails lead to the host's address again. The admin works there all the time.
3. Call the people whose requests came in meanwhile. They are in the new admin.

The runbook's "Back to the version before" is for a faulty deployment on a later day. Never go back to one from before step 2: it was built for the host's address and tells Google to leave the pages out.

## 6. Afterwards

By whoever looks after the site, unless the owner is named.

**The first day**

- [ ] **The owner** sends the sitemap, the list of all pages, to Google ([how](https://support.google.com/webmasters/answer/7451001)) and lets Bing copy it from there ([how](https://blogs.bing.com/webmaster/2019/9/Import-sites-from-Search-Console-to-Bing-Webmaster-Tools/)). Every step is in `docs/listings.md`, parts 2 and 4.
- [ ] In the evening, read the first page of the admin: "Faults the site noted", which stands there only for the role "Owner: everything", and requests whose mail did not go out.
- [ ] Look for requests at the old site too, for two days. New records can take 24 to 48 hours to reach everybody ([Vercel](https://vercel.com/docs/domains/working-with-dns)).
- [ ] Put a day in the calendar, two weeks before the certificate ends (`vercel certs list`). By then the host has to have renewed it, which it does by itself 14 to 30 days before the end ([Vercel](https://vercel.com/docs/domains/working-with-ssl)).

**The first week**

- [ ] Every morning: the first page of the admin.
- [ ] Switch on the nightly check as the runbook says ("The nightly check"), once every line is green on the real domain: a check that is red every night is soon not read. It runs on GitHub at 2:17, India time ([timetable](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)), only in a private repository and only from the branch `main`. At GitHub it needs the variable `LIVE_URL` and the secrets `CRON_SECRET` and `VERCEL_AUTOMATION_BYPASS_SECRET`. Its result stands on the first page of the admin. A mail goes out when something new fails, again after a week, and when all is right again; in the admin under "Last check of the site", "Send the result to", stands who gets it. A run of the other check took about 20 minutes on 25 December; a private repository has about 2,000 free minutes a month ([GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions)).
- [ ] Set the host so that a new version goes live only when both checks at GitHub have passed (runbook, "Every later deployment"). Then deploy something small, and see for yourself that it waits.
- [ ] In Search Console, look under Pages for "Not found (404)" ([how](https://support.google.com/webmasters/answer/7440203)). Each old address there gets a redirect in the admin.
- [ ] Run the check again. `legacy-urls` must still be green on the real domain.
- [ ] **The owner** sees to it that advertisements and the entries at Google Maps, Bing and Apple lead to the right pages and say the same as the site (`docs/listings.md`).
- [ ] Set the time to live back to what it was.
- [ ] After a quiet week, raise HSTS from one day to 30 days (runbook, "Safe connections (HSTS)"). It tells browsers to use only the safe connection.

**The first month**

- [ ] Once a week, look at the visits from Google in Search Console. They may go up and down for some weeks ([Google](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)). The new site itself does not count visitors.
- [ ] Look at the bills for the host, the database and the mail. At the host, **Usage** in the team's sidebar shows for each product what was used and what it costs ([Vercel](https://vercel.com/docs/pricing/manage-and-optimize-usage)). Requests, converted pictures and data sent grow with the number of visitors. There are more requests than visits, because the pages behind the links in view are fetched before the tap: somebody who goes down the whole first page of the Boutique asks for about 40 more, 100 KB together (measured on 26 December). At [the prices for Mumbai](https://vercel.com/docs/pricing/regional-pricing/bom1) of December 2026 that is about one US dollar for ten thousand such visits.
- [ ] In Search Console, open Core Web Vitals, for phones first: how fast the site was for the people who came with Chrome. It should say "Good". "No data available" means too few of them so far; then look again a month later ([Google](https://support.google.com/webmasters/answer/9205520)). If a group of pages is not good, the report names the figure and an example. Begin with the photograph at its top.
- [ ] One month after the step to 30 days, raise HSTS to a year.
- [ ] After a month, **the owner** begins the monthly look of ten minutes (`docs/listings.md`, part 8).
- [ ] Leave the redirects alone, for at least a year ([Google](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)).
- [ ] Delete the extra backups. They hold customers' names, telephone numbers and papers.
- [ ] Switch off the old site when all four are true: its own log shows no visitors any more ([Google](https://developers.google.com/search/docs/crawling-indexing/site-move-no-url-changes)); everything below is saved and has been opened once; it is known what else runs in the same cloud account; **the owner** has said yes.

| Keep from the old site | Why |
|---|---|
| Both of its content stores (named in `docs/discovery/gate-0.md`), exported after the change | Texts, and customers' requests if it kept any |
| The original photographs and films | They may exist nowhere else |
| A copy of its program | To look something up |
| The file with the old records | To compare, if mail makes trouble |

Never cancel these together with it: the domain, the account that keeps its records, the mail, Search Console. Customers' details from the old site are locked away, and deleted when they are no longer needed.
