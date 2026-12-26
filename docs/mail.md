# How mail from the site reaches people

This paper is for setting up and testing the mails that the site sends, and for finding the reason when one does not arrive.

Written on 25 December 2026. What is said about the site was read in its code that day. What is said about other companies was read that day on their own pages, linked beside it. The site is not hosted yet, so nothing here has been tried with real mail.

The owner needs sections 1 to 5 and 8. Sections 6 and 7 are for whoever looks after the site.

## In short

- The site writes to the house, not to visitors. It sends requests from the website, warnings about the gold rate, the result of the nightly check of the site, and links for a forgotten password.
- Until a mail server is set (a computer that passes mails on), it sends nothing. No request is lost by that: each one is kept in the admin (the part of the site where staff sign in), under Enquiries.
- **Recommended: send through Zoho CPaaS**, a service that delivers mail for websites and can keep its data in India. The first month is free, up to 10,000 mails. After that, ₹150 plus tax pays for 10,000 mails, to be used within six months.
- The house's present mailbox stays as it is.

**What the owner does**

1. Now: send the message in section 4 to the company that carries the house's mail.
2. When the site is hosted, not before: open the account (section 5). The free month begins with the sign-up. Allow a week: the domain's records take up to two days, Zoho's check two working days.
3. Then: do the test in section 8 from the phone.

## 1. What the site sends today

| Mail | To | When |
|---|---|---|
| **A visitor's request** | The boutique the visitor chose, or the house's general address if they chose "Either" | At once |
| **Very many requests at once** | The general address and every published boutique together | When more than 60 requests have come within an hour. Those after the 60th are not mailed one by one. This mail comes again every three hours, for as long as more of them come in |
| **A warning about the gold rate** | The address for warnings, or else the general address | When a new rate is more than 3% above or below the last one and waits for a yes, when the rate of the day could not be read by three in the afternoon, when prices are no longer shown, when 22kt has moved more than 3% since the house typed an 18kt figure of its own, and, if the house enters the rate by hand every day, on the last day on which the old one counts. Checked every hour from 8:45 to 18:45. Each is sent once, the one about a rate that could not be read once a day |
| **The result of the nightly check** | The address for this result, or else the general address | When something else fails than the last mail said, when the check stopped before its end, again after a week if nothing has changed, and when all is right again. Every night only if the owner asks for it. The check has to be switched on once the site is live: `docs/runbook.md`, "The nightly check" |
| **A link for a forgotten password** | The address that was typed in, if it has an account | At once. The link works once, for a day. Whoever asks again gets the same link, after ten minutes at the earliest |

Each mail comes from the name in **Site settings** with the word "website" behind it: "Kirthi Diamond Jewellery website". At its foot stand that name, the published boutiques with address and telephone, the general e-mail address, and who answers complaints. What is empty is left out. A fault of the site is not mailed. The owner sees it on the first page of the admin, under "Faults the site noted".

The owner sets the addresses in the admin:

| Address for | Place |
|---|---|
| Requests for one boutique | Boutiques, then the boutique, tab "The boutique", field "Send enquiries for this boutique to". If it is empty, the e-mail in the tab "Address and contact" counts. Press "Publish changes", or nothing is changed |
| "Either", and whatever has no address of its own | Site settings, tab "The house", field "Email". Until the owner changes it, info@kirthidiamonds.com stands there |
| Warnings about the gold rate | Gold rate, field "Send warnings to" |
| The result of the nightly check | Last check of the site, field "Send the result to". Beside it stands the tick "Send it every night, also when nothing failed" |

**Answer requests by phone or WhatsApp.** The form asks for no e-mail address, so "Reply" goes to the site's own sender address and not to the visitor. The visitor gets no mail. The page tells them that the request has reached the house.

**When a request cannot be mailed,** the site tries again within a quarter of an hour, then less and less often, at last every two hours, for about two days. After that the request says "Not sent: the mail server did not take it for two days". The first page of the admin says how many new requests did not go out by mail. After an hour `/health`, the page on which the site says how it is, shows `mail: stuck` as well. Once a mail server is set, the owner or an editor finds the button **Send the mail now** on the page of such a request. Those that came in before are not mailed by themselves, but they have the button too.

## 2. What comes with online buying

This is planned and not built yet. The site will then also write to buyers:

- four or five times in a usual order: how to pay, payment received, work has begun (only for a piece made to order), on its way or ready to collect, delivered;
- when something happens, for example a later date, a cancellation, a return, a refund or a complaint.

The house gets one mail for each paid order. It also hears of refunds to make, of complaints, and of anything that needs a look the same day. If orders need something, a short list comes soon after 9:30 on each day on which a boutique is open.

The plan opens the shop for real payments only after a test mail has arrived and its six-digit code has been typed into the admin.

## 3. Which way to send

**The mailbox the house already has.** No new company and no new bill. But its password would be kept at the host, the company that runs the site, and it opens the whole mailbox. Whether it is allowed depends on who carries the house's mail.

| Mail carried by | Can the site send through it? |
|---|---|
| Google Workspace | Yes, [up to 2,000 mails a day](https://knowledge.workspace.google.com/admin/gmail/send-email-from-a-printer-scanner-or-app). It needs an "app password", a second password for one program, which Google itself [does not recommend](https://support.google.com/accounts/answer/185833) |
| Microsoft 365 | Not for long. The site signs in with a name and a password. Microsoft begins to [switch this off](https://techcommunity.microsoft.com/blog/exchange/reminder-smtp-auth-basic-authentication-will-be-disabled-by-default-soon/4583078) at the end of January 2027. Exceptions last until 31 March 2027 |
| Zoho Mail | No. Its [rules](https://www.zoho.com/mail/help/usage-policy.html) exclude automatic mails and name Zoho CPaaS for them |
| Another company | Ask (section 4) |

**A sending service.** A company that delivers mail for websites and programs. It means one more account.

| | Zoho CPaaS | Amazon SES | Resend |
|---|---|---|---|
| Price | [10,000 mails free](https://help.zoho.com/portal/en/kb/zoho-cpaas/faqs/getting-started/articles/can-i-immediately-start-sending-out-emails-once-i-create-my-account) in the first month. Then [₹150 plus tax for 10,000](https://www.zoho.com/cpaas/pricing.html), to be used within six months | [US$0.16 for 1,000](https://aws.amazon.com/ses/pricing/), no monthly fee | [3,000 a month free](https://resend.com/pricing). Then US$20 a month for 50,000 |
| Limit | 100 a day until Zoho has checked the account, which takes [two working days](https://www.zoho.com/cpaas/help/getting-started.html) | 200 a day, and only to confirmed addresses, until [Amazon agrees to more](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html) | 100 a day while it is free |
| Place | Data in [Mumbai and Chennai](https://www.zoho.com/know-your-datacenter.html), if India is chosen at the sign-up | Sends from [Mumbai](https://docs.aws.amazon.com/general/latest/gr/ses.html) | Data [in the United States](https://resend.com/docs/dashboard/domains/regions) |

**Recommended for the start: Zoho CPaaS.**

1. It works whoever carries the house's mail.
2. It is made for order mails too, so it is set up once and not twice.
3. Its password can only send. It opens nobody's mailbox.
4. A [list](https://www.zoho.com/cpaas/help/processed-emails.html) shows for 60 days what became of each mail.
5. The owner can look after the account. Amazon SES needs a technician.

What it asks for:

- Two packages a year, ₹300 plus tax for a small house. If nobody buys the next one, the mails stop. [Automatic buying](https://www.zoho.com/cpaas/help/subscription.html) can be switched on after the first purchase. It starts when few mails are left. Zoho does not say whether it also starts when a package ends by its date, so write that date into the calendar.
- The sender's name, address, telephone, e-mail and a contact for complaints in every mail. [Zoho's terms](https://www.zoho.com/cpaas/terms.html) say so. Every mail of the site has them at its foot (section 1). **Who answers complaints** in **Site settings** is still empty, so that line is missing until the owner fills it in.
- Visitors' names and numbers pass through one more company. The privacy page should name it.

**If the owner wants no further account** and the mail is with Google Workspace, a mailbox there will do for the start. It should be one of its own for the site, so that its password does not open the house's mail.

Changing later means typing the five settings again (section 6). The site itself stays as it is.

## 4. Message to the company that carries the house's mail

The owner can send it as it is.

> Subject: Questions about our e-mail before our new website starts
>
> Hello,
>
> we are preparing a new website for kirthidiamonds.com. It will be hosted by another company. Please answer these questions. Short answers are enough.
>
> 1. Which product and which plan do we have for our e-mail, and until when is it paid?
> 2. Does our e-mail depend on our present website or its hosting? What must not be cancelled or changed, so that our mail keeps working?
> 3. Where are the records (DNS) of our domain managed, and who has the login?
> 4. Please send us the MX, SPF, DKIM and DMARC records of our domain as they are today. If one is missing, please say so.
> 5. Which other services send mail in our name, as far as you know?
> 6. Can you set up the address website@kirthidiamonds.com, so that mail to it arrives in our present mailbox? What does it cost?
> 7. Our new website will send its mails through a sending service. For this we add one DKIM record and one CNAME record. Does anything on your side speak against it?
> 8. In case we decide otherwise: may a website send automatic mails through one of our mailboxes, signed in with a name and a password? If yes, please name the server, the port, and the limits for an hour and a day. What has to be done when the password changes?
>
> Please do not send passwords by e-mail.
>
> With kind regards
>
> Kirthi Diamond Jewellery

## 5. Setting up Zoho CPaaS

1. **The owner** opens the account in the house's name: [zoho.com/cpaas](https://www.zoho.com/cpaas/), "Get started", country India. [A code comes to the phone](https://www.zoho.com/cpaas/help/getting-started.html). If the house already has a Zoho account, it can be used. The former name, ZeptoMail, still stands in some places.
2. **The owner** invites whoever looks after the site, with the role ["Postmaster"](https://www.zoho.com/cpaas/help/manage-users.html). The other roles cannot add a domain.
3. **Whoever looks after the site** adds the domain. Zoho then shows [two records](https://www.zoho.com/cpaas/help/domains.html): the seal called DKIM (section 7), and one of the type CNAME, through which mails that could not be delivered come back to Zoho.
4. **Whoever holds the login for the domain** types in both. Zoho can send them to this person: "Share records with colleague". At Cloudflare the CNAME record is set to ["DNS only"](https://www.zoho.com/cpaas/help/dns/cloudflare.html).
5. **Whoever looks after the site** presses "Verify" after one or two days. Before that no mail goes out. ["Send test email"](https://www.zoho.com/cpaas/help/getting-started.html) at Zoho then shows whether the service works by itself.
6. **The owner** fills in the ["Customer validation form"](https://www.zoho.com/cpaas/help/getting-started.html) in the first week. When Zoho has said yes, and before the free month ends, the owner buys the first package and switches on automatic buying. A credit card is charged by itself. With other ways of paying a reminder comes, to be paid [within 15 days](https://www.zoho.com/cpaas/help/subscription.html).
7. **The owner** fills in **Who answers complaints** in **Site settings**, tab "The house": the name, and under "How to reach them" a telephone number or an e-mail address. **Whoever looks after the site** types the five settings (section 6) and names Zoho on the privacy page.

## 6. The five settings

SMTP is the way in which a program hands a mail to a mail server.

| Setting | What goes in with Zoho CPaaS | Type |
|---|---|---|
| `SMTP_HOST` | The server's name, as Zoho shows it under ["SMTP/API", "SMTP"](https://www.zoho.com/cpaas/help/smtp-home.html) | Config |
| `SMTP_PORT` | `465`. The connection is then encrypted from the first moment. On another port the site asks the server to encrypt it, and sends nothing when it cannot | Config |
| `SMTP_USER` | `emailapikey` | Config |
| `SMTP_PASS` | The password shown there | Secret |
| `SMTP_FROM` | `website@kirthidiamonds.com`, the address and nothing else. It must exist and be read, because replies go there. Until it exists, take the house's present address. The site adds the name by itself (section 1) | Config |

They are typed at the host, Vercel: open the project, then [Environment Variables](https://vercel.com/docs/environment-variables/managing-environment-variables). Choose "Production" only, so that trial versions of the site write to nobody. ["Secret"](https://vercel.com/docs/environment-variables/sensitive-environment-variables) means that nobody can read it there again. The settings count after the next deployment, when the site is put online anew. They go into no file, chat or e-mail.

`CRON_SECRET` must be set as well, a long random value. `docs/runbook.md` says how to make it ("Settings on the host"), and that the nightly check needs the same one at GitHub. Without it a mail that failed is not tried again, and neither the warnings about the gold rate nor the result of the nightly check go out. The live site is not put online without it.

With a mailbox at [Google Workspace](https://knowledge.workspace.google.com/admin/gmail/send-email-from-a-printer-scanner-or-app): `smtp.gmail.com`, `465`, the full address of the mailbox, the app password, and the same address as sender.

## 7. The three records that prove a mail is genuine

Every domain has a public list of records, called DNS. Mail servers look there before they trust a mail. Gmail [asks every sender for SPF or DKIM](https://support.google.com/mail/answer/81126) and recommends all three. Without them a mail may be put into junk or refused.

Zoho CPaaS needs its DKIM record and its CNAME record, and [no line in SPF](https://www.zoho.com/cpaas/help/domains.html). The present SPF record stays as it is.

To look a record up on the phone, open [toolbox.googleapps.com/apps/dig](https://toolbox.googleapps.com/apps/dig/), type the name and tap "TXT".

**SPF.** SPF is a public list of the servers that may send mail in the name of your domain. A mail server that receives a mail compares the sending server with this list.

- Example. Type: `TXT`. Name: `@`, the domain itself. Value: `v=spf1 include:PROVIDER ~all`. Replace PROVIDER with the name your mail company gives you. At Google it is [`_spf.google.com`](https://knowledge.workspace.google.com/admin/security/set-up-spf).
- Look up `kirthidiamonds.com`. One line, and only one, begins with `v=spf1`.

**DKIM.** DKIM is a seal on each mail, made with a secret key that only the sending company has. The matching public key stands in the records, so anybody can check that the mail is genuine and was not changed on its way.

- Example. Type: `TXT`. Name: `SELECTOR._domainkey`. Value: [`v=DKIM1; k=rsa; p=LONG-KEY`](https://knowledge.workspace.google.com/admin/security/set-up-dkim). The sending company gives you SELECTOR and the key.
- Look up `SELECTOR._domainkey.kirthidiamonds.com`. There is a line with `p=` and a long key.

**DMARC.** DMARC tells mail servers what to do with a mail in your name that has neither proof: deliver it, put it into junk, or refuse it. It also names an address for reports about the mails sent in your name.

- Example. Type: `TXT`. Name: `_dmarc`. Value: [`v=DMARC1; p=none; rua=mailto:REPORTS@YOUR-DOMAIN`](https://knowledge.workspace.google.com/admin/security/set-up-dmarc).
- Look up `_dmarc.kirthidiamonds.com`. One line, and only one, begins with `v=DMARC1`.
- Set it when the others have worked for 48 hours. `p=none` only watches. The reports are files for machines, so they get an address of their own. Change `none` to `quarantine` (junk) only when the reports show that the house's ordinary mail passes too. Otherwise that mail lands in junk.

**Usual mistakes**

| Mistake | What happens | Right |
|---|---|---|
| Two SPF records, one for each provider | Only one is allowed. With two, mail [may land in junk](https://knowledge.workspace.google.com/admin/security/troubleshoot-spf-issues). Two DMARC records [count as none](https://www.rfc-editor.org/rfc/rfc9989.txt) | One record with both: `v=spf1 include:ONE include:TWO ~all` |
| The right record under a wrong name | Nobody finds it. Some companies [add the domain by themselves](https://www.zoho.com/mail/help/adminconsole/dkim-configuration.html), and then it stands there twice | Type only the part before the domain, then look the record up |
| The proxy is on for a mail record. The proxy is Cloudflare standing in front of a website, shown as an orange cloud | [Mail does not pass through it](https://developers.cloudflare.com/dns/troubleshooting/email-issues/) | "DNS only" for the CNAME record and for the name of the mail server |
| The whole domain moves to the new host without its mail records | The house gets no mail, because the MX record is missing. It names the server for incoming mail | [Change only the website's record](https://vercel.com/docs/domains/working-with-domains/add-a-domain) and leave the others where they are |

## 8. The test

The site is online, and sections 5 and 6 are done.

1. **Whoever looks after the site** opens the log of the new deployment, the host's record of what happened. The sentence "SMTP_HOST is not set" must be gone.
2. **The owner** enters an address for each boutique (section 1) and presses "Publish changes".
3. **The owner** opens the contact page (`/contact`) on the phone and sends three requests with their own name and number: Kochi with the words "Test 1", Calicut with "Test 2", Either with "Test 3". The words tell you which mail is which. The very same request, sent again within ten minutes, counts as one.
4. **The owner** waits ten minutes. Three mails must be there, each at the right address. Look in the junk folder too.
5. **The owner** opens the three tests in the admin, under Enquiries. "Mail to the boutique" must say "Sent", and "Sent to" must show the right address.
6. **The owner** logs out of the admin, taps "Forgot password?" and types their address. The mail "A new password for the Kirthi admin" must come, and its link must open. Nothing has to be typed there: the old password stays. The page says "Look in your mail" in every case, so only the mail is proof.
7. **The owner** checks the seal. Open one of the mails in the Gmail app, tap ["View details", then "View security details"](https://support.google.com/mail/answer/180707?hl=en&co=GENIE.Platform%3DAndroid). "Mailed by" and "Signed by" must both end with `kirthidiamonds.com`. If the house's mail is not with Google, enter a Gmail address in step 2, send one more test, and put the right address back. Press "Publish changes" both times.
8. **The owner** deletes the tests under Enquiries.

It works when steps 4 to 7 are right. Do it again after every change to the five settings or to the domain's records. There is no test for the warning about the gold rate. It takes the same way, so check that its address is right (section 1). The mail about the nightly check can be tried once the check is switched on: tick "Send it every night, also when nothing failed" for one night.

**If a mail does not come**

| "Mail to the boutique" says | Meaning | What to do |
|---|---|---|
| Sent | The mail has left the site | The owner looks in junk. Whoever looks after the site looks in [Zoho's list](https://www.zoho.com/cpaas/help/processed-emails.html) |
| Could not be sent yet | The mail server refused it or did not answer | Whoever looks after the site reads the reason in the log. After **Send the mail now** it also stands on the screen. `EAUTH`: name or password wrong. `EDNS`: server name wrong. `ETIMEDOUT`, `ECONNECTION`, `ESOCKET`: no connection, check the port. `ETLS`: the server does not encrypt on this port, take 465. `EENVELOPE`: sender or receiver refused. `EMESSAGE`: the mail itself refused |
| On its way, for more than half an hour | Most likely the timer that runs every ten minutes does not run | Whoever looks after the site checks `CRON_SECRET` and whether the host makes its timed calls. **Send the mail now** sends this one meanwhile |
| Not sent: no mail server or address is set | One of the two is missing | The owner checks the addresses, whoever looks after the site the settings. Then **Send the mail now** |
| Not sent: it may not be from a person | A field was filled in that people cannot see. The first page of the admin counts such a request apart. One with more than two links, or sent within two seconds, is mailed all the same, with a note above the visitor's words | The owner or an editor reads it in the admin. If it is from a person, **Send the mail now** sends it |
| Not sent: very many came at once | More than 60 requests came within an hour. The first 60 were mailed as usual. Those after them are kept and not mailed one by one: the mail about very many requests tells of them (section 1) | The owner or an editor reads them in the admin. **Send the mail now** sends a single one |
| Not sent: the mail server did not take it for two days | The site has given up trying | Whoever looks after the site finds the reason, as for "Could not be sent yet". Then **Send the mail now** |

**If the link for a new password does not come,** the owner types a new password for that person under Settings, Users. If the mail server did not take the mail, that stands under "Faults the site noted", with the same word for the reason as in the table. For the owner's own account, `docs/runbook.md` says what to do ("Somebody has lost their password"). **The warning about the gold rate** is tried again every hour, **the result of the nightly check** the next night. Both also stand on the first page of the admin; why the mail did not go out stands only in the log. **The mail about very many requests** is tried again like a request.

**If a request is not under Enquiries at all,** it was not stored, and the visitor read so on the page, with the numbers to call. Either the database did not take it, or very many had come within a day: both stand under "Faults the site noted". Or too many had come over the same connection within an hour, or it looked like one of very many that machines had sent that day.

## 9. What is not known

The questions for the owner stand in `docs/questions.md`: who carries the mail, who holds the login for the domain, which other services send mail in the house's name, who is the contact for complaints, and how many orders to expect. One package is enough for more than 1,600 orders with six mails each.

| Question | Who can answer |
|---|---|
| Whether SPF, DKIM and DMARC are there today. They were not looked up for this paper | The company that carries the mail (section 4), or whoever holds the login for the domain |
| Whether automatic buying also starts when a package ends by its date | Zoho's support |
