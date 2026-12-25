# The admin, for the people who use it

A first edition, written while the admin is being built. It covers what works today. Screens will change a little as the page designs arrive, and this handbook is updated with them.

You sign in at `/admin` on the website's address, on a phone or a computer.

![The dashboard on a phone](admin-dashboard-phone.png)

## What you see first

The dashboard shows four things:

1. **New enquiries.** Requests sent from the website. Tap one to read it, add notes, and mark it "In hand" or "Done".
2. **Drafts not yet published.** Anything written but not yet on the website.
3. **Media that cannot be shown yet.** Photographs and films still missing their alt text or provenance.
4. **Last check of the site.** The result of the nightly check, once the site is live.

Below that is everything you can edit, in groups: The Boutique, Writing, Stories, Pages, The house, Library, Enquiries and Settings.

## Three roles

| Role | Can do |
|---|---|
| Owner | Everything, including users, site settings, and approving AI-extended media |
| Editor | Write and publish; manage redirects |
| Contributor | Write drafts. An editor or the owner publishes them. |

The first account created is the owner's. Only the owner adds people or changes roles.

## Adding a photograph or film

1. Open **Media library** and choose **Create new**, or drop several files at once.
2. Write the **alt text**: what the picture shows, for someone who cannot see it.
3. Choose its **provenance**:
   - **Original**: a real photograph or film of Kirthi's work, people or premises. Give the photographer or source, and the date.
   - **AI-extended from an original**: link the original it was made from, name the tool, say what was done. The owner then records his approval.
4. Save. When the item is complete, "Ready to appear on the site" is ticked.

There is no option for material made from nothing. It is never used.

An original that other items were made from cannot be deleted, and nothing in use on a page can be deleted. The admin tells you where it is used.

## Adding a piece

![Editing a piece on a phone](admin-edit-phone.png)

1. Open **Pieces** and choose **Create new**.
2. Give it a **name**. That is the only thing required.
3. Fill in as much or as little as you wish in the tabs: The piece, Images and film, Metal and stones, Selling, Related. Anything left empty simply does not appear on the page.
4. Use the **eye** button to see the page as it will look, at phone, tablet or desktop width.
5. Choose **Publish changes**. The piece is on the website within seconds.

The Boutique shows nothing until a piece is published. Nothing was put there for you.

## Adding a bridal story

1. Open **Bridal stories** and choose **Create new**.
2. Give it a **title**. The address is made from it, in the field **Slug** at the side. If the title is in Malayalam, type a short address in Latin letters there, for example `wedding-in-thrissur`. Otherwise the address is a code.
3. Under **Consent to publish**, tick the confirmation and attach the signed document. A story cannot be published without both. The tick, the document and your notes stay in the admin: they are never sent to the website. The document cannot be deleted while a story or a commission names it.
4. Write the bride's name exactly as she permits it, or leave it empty. Write the date of the wedding with the day first and with strokes: `15/08/2026`. The page shows the month and the year, never the day. Look at the month under the title before you publish.
5. **Hero image or film** is the picture at the top of the page, and the one shown wherever the story is listed or shared. A story without one is listed by its title alone.
6. Under **Photographs and film**, add the photographs in the order they should be seen. The page lays them out by itself and never crops them: a wide one has a row to itself, two upright ones stand side by side, a single upright one on its own. In a long run of one shape the page changes between one and two. To make a pair, put two upright photographs one after the other.
7. Under **The pieces**, choose the pieces she wore, or describe them with a photograph each. How long it took is there too, and the credits: who photographed and filmed the day, with a link to their website if they have one.
8. Use the **eye** button to see the page, then choose **Publish changes**.

The title and the consent are all that is required. Whatever you leave empty does not appear.

Anyone can read the address of a story and the names of the files you upload. Leave the family's name out of both, unless they have agreed to it.

Each story has its own address, `/brides/` followed by its name, and leads to the next one. To show stories on a page, add the block **Selection of bridal stories** to it. Choose them by hand, or set it to **Latest**: the newest wedding comes first, and stories without a date come last. A story with a number under **Sort order** goes before the others, the lowest number first. The block shows six unless you set another number.

If the family changes its mind, open the story and choose **Unpublish**. Within seconds it is gone from its address, from every page that showed it, and from the lists search engines read. A search engine removes its own copy when it next visits. The photographs stay in the Media library, and someone who has the address of one, or guesses its name, can still open it. If the family wants them gone too, delete the story first, then the photographs. A copy can still be seen for some hours by someone who has just looked at it.

If you changed the address of a story, the old address leads to the new one only while the story is on the website. It stays in the list under Settings, Redirects, until you delete the story.

## Adding a commission

1. Open **Custom commissions** and choose **Create new**.
2. Give it a **title**, and fill in **Consent to publish** as for a bridal story. These two are all that is required.
3. Add what you have: the client's brief, the sketches, the choice of stone, the computer model, the making in stages, the finished piece, how long it took, and the client's words. Fill in how long it took only when the piece is finished.
4. Use the **eye** button to see the page, then choose **Publish changes**.

With at least one sketch and one photograph of the finished piece, the page shows the first of each together. One lies over the other, with a handle to slide between them. Choose two that show the piece from the same side and have the same shape. If their shapes differ, they stand side by side.

Each commission has its own address, `/bespoke/` followed by its name, and leads to the next one. To show commissions on a page, add the block **Selection of commissions** to it. Addresses, order and taking down work as for a bridal story.

## People, dates and techniques

**People**, **Timeline** and **Craft techniques** are three lists under The house. Each entry is written once and can be shown on any page:

1. Add the entry to its list. There are no drafts here: saving an entry publishes it, and a change to it appears on the website within seconds.
2. Open the page it belongs on, and add the block with the same name as the list.
3. The block shows the whole list. To show only some of it, set **Show** to **Chosen by hand** and pick them, in the order you want.

People and techniques follow their **Sort order**, lowest number first. Dates follow the year, and one without a year, such as "Today", comes last.

## Why something will not publish

The admin stops a page from being published and tells you why, in a sentence:

- **A word the house does not use.** It names the word and where it is. The list is under Settings, Banned vocabulary.
- **An image without alt text or complete provenance.** It names the file and what is missing.
- **A bridal story or commission without consent.** Tick the confirmation and attach the consent document.
- **You are a contributor.** Save the draft and ask an editor or the owner.

## Changing your mind

- **Drafts.** Your work saves by itself as you type. Nothing reaches the website until you publish.
- **Versions.** Every published version is kept. Open **Versions** on any page and restore an earlier one.
- **Unpublish.** Takes the page off the website and keeps it as a draft.

## Addresses and redirects

Each page's address is made from its title. If you change the address of a published page, the old address is sent on to the new one automatically. To send any other old address somewhere, add it under Settings, Redirects.

## Words and facts used in many places

- **Facts** (Settings): founding year, lead times, how a piece is priced. Change them here once and every page follows.
- **Boutiques** (The house): address, phone, hours. The same.
- **Home page** (Pages): the headline, the captions for each part of the necklace, and the sections below.
- **Navigation** (Settings): the menu, its order and its wording.

## Search and sharing

Every page has a **Search and sharing** tab. It shows how the page will look in a search result and counts the characters as you type. Leave it empty and sensible defaults are used.

## Not here yet

Film is uploaded as a file but is not yet converted for fast playback on phones. Scheduling a page to publish at a set time is not yet switched on. Two-step sign-in for the owner is not yet available. Each is noted for a decision.
