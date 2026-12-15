# App Full Description

> **Status:** Describes the app as planned in `Plans/1 - Initial Development Plan.md`. Update as features ship. Per-feature detail lives in `docs/dev_notes/Features/`.

## What it is
BandManagerSuite is a professional management workspace for bands. It brings together the work a band manager, publicist, social media manager, and accountant would do: profile and press kit, outreach, social posting, music performance tracking, and finances. AI assistants plan and draft the work, and platform integrations carry it out and measure the results.

It is built for any band. It was created by the band **Night Delay**, who also make custom software, and its look comes from the Night Delay logo.

## Who it's for and why
- **New bands** that don't know where to start. The Band Manager AI gives a concrete plan and teaches the process along the way.
- **Growing independent bands** that know what to do but lack time. Batch post generation, scheduled posting, and AI-drafted pitches save hours each week.
- **Managers of multiple acts** who need one place for every band's stats, money, and outreach.

## Features

### Band Profile
The band's core information: bio, members, genres, location, influences, goals, links, and a media library (photos, logos, audio, video, press kit). It produces a shareable **EPK** page. Every AI feature reads the profile, so the more complete it is, the better the AI's output. A completeness meter encourages users to fill it in.

### Band Manager
A chat with an AI that acts like an experienced professional band manager. It knows the band's profile, catalog, streaming and social stats, finances, and outreach progress. It can answer questions ("Is it time to hire a publicist?"), build plans ("90-day plan for our next single"), and take actions: draft outreach, generate posts, log expenses, run projections. Every action needs the user's confirmation. It also keeps running notes on the band's goals and decisions.

*Built so far (Phase 2):* conversations saved per band, streaming answers, and manager notes (the AI offers to save goals, decisions, and commitments, and the band can edit them). Today it knows the profile, lineup, media library, music catalog and stats, money (ledger), gigs, and notes; it can check profile gaps, look up and compare track numbers, summarize finances, run "what if" projections, log expenses and revenue, list and add gigs, review how shows went, draft booking pitches, look up outreach contacts and campaigns, and link to app pages, and (since Phase 7) read the social media numbers. Each later section adds its data and actions as it ships. AI use is capped by a monthly allowance per band.

### Music Manager
The band's catalog of releases and tracks, with performance stats per song: streams, sales, and revenue imported from Spotify for Artists, DistroKid, Bandcamp, and similar reports (or typed in by hand). Users can compare songs and see which ones are growing.

*Built so far (Phase 3):* releases and tracks with artwork (from the media library, or Spotify's), ISRCs and UPCs; linking the band's Spotify artist to import the catalog, re-synced daily; a CSV import wizard with presets for Spotify for Artists, DistroKid, Bandcamp, and a template, which matches rows to songs by ISRC then title, previews the result, and can be undone; a Stats tab with monthly charts by platform, top tracks, and a side-by-side comparison of up to 8 songs. The Band Manager can now read the catalog and the numbers. Spotify stopped sharing follower counts and popularity with apps like this one in 2026, so streams come from imported reports.

### Gigs
Everything about playing live. A venue list with capacity and booking contacts, a calendar of upcoming and past shows, and a booking pipeline that moves each gig from inquiry to hold, confirmed, and played. The AI drafts booking pitches to venues using the band's EPK and track record. Each gig records its schedule, deal terms, tickets sold, and merch sales. Its income and expenses flow into Costs & Revenue, so the band can see which shows actually make money. "Promote this gig" opens the social post generator with the gig already filled in.

*Built so far (Phase 5):* a Shows list (upcoming and past, grouped by month, with status, turnout, and what each show made), a month calendar, a booking pipeline board (drag a gig from inquiry to hold, confirmed, played, or cancelled), and a venue list with booking contacts. Each gig has its schedule, deal (guarantee, door or ticket split, or free) with the expected payout, tickets sold and sell-through, notes, and its money: income and costs are ledger entries linked to the gig (merch included), so its profit shows on the gig and in Costs & Revenue. "Draft pitch" writes a booking email for a venue from the band's profile, EPK link, streams, and past draw at similar rooms, ready to copy, open in your mail app, or (since Phase 6) save to Direct Promotion to send and follow up. The Band Manager knows what's coming up and how shows went, can list gigs, draft pitches, and add gigs (after you confirm). "Promote on social" (since Phase 7) opens the social post generator with the gig filled in, and "Plan promotion" hands the gig to the Band Manager. Played gigs also feed Projections' "Use my numbers".

### Direct Promotion
An outreach workspace for press, music reviewers, blogs, radio, and playlist curators. Users keep a contacts list, run campaigns (usually tied to a release), and track each contact on a pipeline board. The AI writes a personalized pitch for each contact. Users review the drafts and then send them, and follow-up reminders keep campaigns moving. A guide chat explains the outreach process and how to do each step in the app.

*Built so far (Phase 6):* a contact list (press, reviewers, blogs, radio, playlist curators, labels, bookers, promoters, and the venue contacts from Gigs) with genres, location, tags, notes, and a do-not-contact flag; search and filters; adding people to a campaign in bulk; and a CSV import that matches columns, previews what will be imported, and explains rows it leaves out. Campaigns are tied to a release, a gig, or another goal, with a brief that sets the angle. Each campaign has a board (To pitch → Pitched → Followed up → Replied → Won/Lost) and a Review drafts view. Claude writes a personal email to each person from the band's profile, press kit link, streams, the campaign brief, the release or show, and what the band knows about that person, one at a time or for everyone in To pitch at once; every draft waits for review. Emails are sent from the app through Resend (in the band's name, with replies going to the band's own email), scheduled for later, or sent from the band's own email and marked as sent. Sending sets a follow-up reminder (a week after a pitch), and the Follow-ups tab lists who's due, what's scheduled, and anything that didn't send. Replies are logged by hand. Release and gig pages can start a campaign, and booking pitches from Gigs can be saved here to send and follow up. The Direct Promotion guide sits beside the page: it teaches how to pitch each kind of contact and when, points to the right buttons, and can find contacts, set up campaigns, add people, and write drafts (after you confirm). It never sends anything itself. The Band Manager also knows the outreach summary.

### Social Media Promotion
Tools for growing the band on social media. The batch generator creates many platform-ready posts at once, based on a goal and tone. A content calendar and approval queue handle scheduling, and approved posts publish automatically. Analytics show follower growth, engagement, best posting times, and top-performing content. A guide chat explains strategy and how to use the tools.

*Built so far (Phase 7):* connections for Instagram (Business/Creator accounts), Facebook Pages, TikTok, and YouTube. A batch generator: pick a goal (release hype, gig promo, behind the scenes, announcement, fan engagement, throwback), the platforms and how many posts for each, a tone, and anything to mention, and Claude writes each post for its platform (length, hashtags, titles) from the band's profile, music, and plans, attaching fitting photos and videos from the media library or suggesting what to shoot. It can spread them over the coming days at good times. Every post waits in Needs review: edit it, add or reorder media, and see right away anything the platform won't accept, then approve it (one at a time or the whole batch). Approved posts are scheduled for the app to publish (connected accounts) or planned as reminders to post by hand: copy the caption, download the files, and mark it as posted. A month/week calendar shows every post next to the band's gigs and release dates, and posts can be dragged to another day. Scheduled posts publish in the background; if one doesn't go out, the reason shows on every Social page and it can be tried again. Followers and post numbers sync daily for connected accounts and can be entered by hand for the rest. Analytics show followers per platform with a simple "at this pace" trend, engagement by month, top posts, the best days and times to post (in your time zone), and which kinds of posts and goals do best. Gig and release pages have "Promote on social". The Social Media guide sits beside the page: it plans posts around releases and shows, reads the numbers, and writes posts for review (after you confirm). It never publishes anything itself. The Band Manager also knows the social summary. Until each platform approves the app, TikTok posts go up as private and YouTube uploads stay private.

### Costs & Revenue
A ledger of expenses and income with categories, plus dashboards showing spend vs. earnings over time, by category, by release, and by gig. Gig income and expenses come in automatically from the Gigs section. The **Projections** tool lets users model scenarios (fan growth rate, streams per fan, payout rates, merch and ticket sales, ad spend) to estimate future revenue and break-even, and compare scenarios side by side.

*Built so far (Phase 4):* a ledger of expenses and revenue with categories, optional links to releases, search and filters, and automatic conversion of other currencies (at the reference rate on the entry's date, or your own rate). Importing a DistroKid or Bandcamp report turns its earnings into revenue entries, one per month, store, and release, and can be undone. The Overview shows monthly revenue vs. expenses, a running total, where money comes from and goes, revenue by release, and (since Phase 5) revenue by gig. Projections has sliders for listener growth, ads, streams and payouts, gigs, merch, and costs; it shows the break-even month and running total live, saves scenarios, compares up to four, can start from the band's own recent numbers, and can hand a scenario to the Band Manager. The Band Manager can read the money summary, run projections, and log entries (after you confirm).

### Settings
Account, bands and membership (invite members, assign roles), light/dark appearance, connected platforms, AI preferences (tone, budget), notifications, and data export.

*Built so far (Phase 8):*
- **Account:** edit your name, see how you sign in and your bands, show the welcome tour again, sign out, or delete your account. Bands where you're the only member go with it, and you can't leave a band without an owner.
- **Band & members:** rename the band, change roles (owner, member, viewer), remove people, leave, or delete the band.
- **Invites:** owners create invite links, emailed when email is set up or copied by hand. Each works once and expires in a week. Someone who isn't signed in signs in and lands right back on the invite.
- **Appearance & app:** pick the theme and install the app on this device.
- **Connections:** Spotify, every social account, and email sending in one list, with status, last sync, Sync now, and Disconnect.
- **AI:**
  - A **writing voice** for the band (a tone plus style notes) that every AI writer and chat follows.
  - Owners can lower the monthly AI allowance.
  - Usage is shown by feature, by person, and over six months.
- **Notifications:** turn on push notifications per device, and choose push or email per event for each band. The events are a post that failed, a post that went out, follow-ups due, a gig tomorrow, the AI allowance running low, and someone joining.
- **Data:** download everything as one JSON file, or CSVs of money, contacts, gigs, tracks, and posts.

### Everywhere
- Clean, futuristic design inspired by the Night Delay logo: black and cream, with purple and green accents, pill shapes, and thin outlines. Light and dark modes.
- Fully responsive, with layouts tuned for both desktop and mobile. Installable on phones and desktops as a PWA (since Phase 8): it opens in its own window, shows an offline page when there's no connection, and can send push notifications.
- A welcome tour on first sign-in walks through every section and ends with a getting-started checklist (Phase 8).
- Multi-band: one account can belong to several bands and switch between them.
