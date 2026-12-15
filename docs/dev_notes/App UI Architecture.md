# App UI Architecture

> **Status:** The shell, sign-in, onboarding, and section placeholders are built (Phase 0). Band Profile and the public EPK are built (Phase 1). The Band Manager chat is built (Phase 2). The Music Manager is built (Phase 3). Costs & Revenue is built (Phase 4). Gigs is built (Phase 5). Direct Promotion and its guide chat panel are built (Phase 6). Social Media Promotion and its guide are built (Phase 7). Settings, the installable app (PWA), the welcome tour, and in-frame loading and error states are built (Phase 8). The AI guide chats are also given this map so they can direct users around the UI.

## 1. Shell ✅

```
Desktop (≥ lg, 1024px)                           Mobile (< lg)
┌──────────┬──────────────────────────────┐      ┌──────────────────────────┐
│ Wordmark │ Top bar: band switcher ·     │      │ Top bar: BMS · band · 👤  │
│──────────│ account menu (theme inside)  │      ├──────────────────────────┤
│ Band     │──────────────────────────────│      │                          │
│ Profile  │                              │      │      Section content     │
│ Band Mgr │       Section content        │      │                          │
│ Music    │   (+ optional right-side     │      │  (guide chat = bottom    │
│ Gigs     │    guide chat panel)         │      │   sheet / full screen)   │
│ Direct   │                              │      │                          │
│ Social   │                              │      ├──────────────────────────┤
│ Costs &  │                              │      │ Tab bar: 4 primary + More│
│ Revenue  │                              │      └──────────────────────────┘
│──────────│                              │
│ Settings │                              │
│ Made by  │                              │
│ Night    │                              │
│ Delay    │                              │
└──────────┴──────────────────────────────┘
```

- The sidebar collapses to icons only, with a toggle at the bottom. The state is remembered in a cookie. The active item gets a purple pill highlight and the three-dot motif.
- The page title is not shown in the top bar. Each page shows its own `PageHeader` (italic title + description).
- Mobile tab bar, set in `config/navigation.ts` (`mobile: 'tab' | 'more'`): Manager, Music, Gigs, Social, and **More**. More opens a bottom sheet with Band Profile, Direct Promotion, Costs & Revenue, and Settings. The active tab shows three dots above its icon.
- Band switcher (top bar): lists the user's bands and their roles, plus "Create a band" (`/onboarding?new=1`). Switching re-scopes every section. People join a band with an invite link from Settings → Band & members (Phase 8).
- Account menu: name and email, theme, **Install app** (when the browser offers it, Phase 8), and Sign out.
- Welcome tour (Phase 8): a modal shown after sign-in until finished or skipped. Settings → Account can show it again.
- Account menu (avatar): name and email, Theme (Dark / Light / System), and Sign out.

## 2. Routes & Screens

Routes marked ✅ are built. Every other section route exists as a placeholder ("Coming in Phase N"), and the sub-views listed for it are planned.

| Route | Screen | Sub-views |
|-------|--------|-----------|
| `/` | Redirects to `/manager` (`DEFAULT_ROUTE`) ✅ | |
| `/signin` | Sign in ✅ | Google · email magic link · dev login (each shown only if configured) |
| `/signin/check-email` | "Check your email" after requesting a magic link ✅ | |
| `/onboarding` | Create band: name, based in, genres ✅ | Shown when the user has no band. `?new=1` adds another band. |
| `/profile` | Band Profile ✅ | Tabs: **Details** (`/profile`: form, AI bio, completeness meter, EPK card) · **Members** (`/profile/members`) · **Media** (`/profile/media`) |
| `/epk/[slug]` | Public EPK ✅ | Public, no shell, no sign-in. 404 unless an owner published it. |
| `/manager` | Band Manager chat ✅ | Full-height page. Desktop: thread list + AI usage meter (left) · chat · manager notes (right, from xl). Below lg/xl, "Chats" and "Notes" open as sheets. `/manager` = new chat (starter prompts); `/manager/[threadId]` = a conversation (404 if not the active band's). |
| `/music` | Music Manager ✅ | Tabs: **Catalog** (`/music`: release grid, tracks without a release, "New release") · **Stats** (`/music/stats?metric=&range=&tracks=`: tiles, monthly chart by platform, by platform, top tracks, track comparison) · **Import** (`/music/import`: CSV wizard + past imports with Undo) · **Spotify** (`/music/spotify`: link artist, Sync now, Unlink). Release page: `/music/releases/[releaseId]` (artwork, details, tracklist, streams chart; 404 if not the active band's). A track's chart icon opens Stats with that track compared. |
| `/gigs` | Gigs ✅ | Tabs: **Shows** (`/gigs?when=upcoming\|past&status=`: gigs by month, status chips, turnout, net; past tiles; "needs an update" for past open gigs) · **Calendar** (`/gigs/calendar?month=YYYY-MM`: month grid, a day list on phones) · **Pipeline** (`/gigs/pipeline`: Kanban by status, drag or move menu) · **Venues** (`/gigs/venues`: search, table / list). Gig page `/gigs/[gigId]` (status menu, schedule, deal and payout, money from linked ledger entries, booking contact, notes, Edit/Draft pitch/Plan promotion/Delete). Venue page `/gigs/venues/[venueId]` (details, tiles, booking contacts, shows, Add gig here, Draft pitch). Add/edit gig, venue, and contact in dialogs. |
| `/promotion/direct` | Direct Promotion ✅ | Tabs: **Campaigns** (`/promotion/direct?archived=1&new=release:<id>\|gig:<id>`: campaign cards with stage bar, reply rate, due/draft/scheduled badges; New campaign dialog) · **Contacts** (`/promotion/direct/contacts?q=&type=&genre=&where=&tag=&page=&new=1`: filters, table / list, selection bar → Add to campaign, Add contact, Import CSV) · **Follow-ups** (`/promotion/direct/follow-ups`: didn't send, due, scheduled). Campaign page `/promotion/direct/campaigns/[campaignId]?view=board\|review&thread=<id>` (header actions, tiles, Kanban by stage with sideways scroll, Review drafts, Add contacts and Draft pitches dialogs, conversation dialog with the draft editor). Contact page `/promotion/direct/contacts/[contactId]` (details, do-not-contact, campaigns, add to campaign). Import `/promotion/direct/contacts/import`. **Ask the guide** opens the guide chat panel on every tab. |
| `/promotion/social` | Social Media Promotion ✅ | Alerts above the tabs (posts that didn't publish; accounts to reconnect). Tabs: **Posts** (`/promotion/social?view=upcoming\|review\|posted\|failed&platform=&batch=<id>&more=`: view chips with counts, platform filter, rows with thumbnail, status, time, checks, numbers, Approve; a batch view with Approve all) · **Calendar** (`/promotion/social/calendar?view=month\|week&date=`: posts in the viewer's time zone with gigs and releases as reference chips; drag to another day; agenda on phones) · **Create** (`/promotion/social/create?goal=&release=&gig=`: batch generator, Blank post) · **Analytics** (`/promotion/social/analytics?range=30\|90\|365`: tiles, follower lines with "at this pace", engagement by month, top posts, best times, what works; Update followers) · **Connections** (`/promotion/social/connections?connected=&error=&pick=facebook`: per-platform cards, Connect/Reconnect/Sync now/Disconnect, Facebook Page picker). Post page `/promotion/social/posts/[postId]` (editor with media picker and checks; Publish panel: Schedule / Plan for / Post now / Try again; Post it yourself: Copy caption, downloads, Mark as posted; Numbers with Log numbers). **Ask the guide** opens the Social Media guide on every tab. |
| `/finance` | Costs & Revenue ✅ | Tabs: **Overview** (`/finance?range=`: tiles, revenue vs. expenses by month, running total, by category, revenue by release, revenue by gig) · **Ledger** (`/finance/ledger?kind=&category=&release=&gig=&range=&q=&page=`: filters, totals, table on desktop / list on phones, add/edit in a dialog, two-step delete) · **Projections** (`/finance/projections`: grouped sliders, live tiles and charts, saved scenarios, compare up to 4, "Use my numbers", "Ask the Band Manager") · **Import** (`/finance/import`: the shared CSV wizard, earnings → revenue entries, plus past imports with Undo) |
| `/settings` | Settings ✅ | Tabs (each its own page): Account (`/settings`) · Band & members (`/settings/band`) · Appearance & app (`/settings/appearance`) · Connections (`/settings/connections`) · AI (`/settings/ai`) · Notifications (`/settings/notifications`) · Data (`/settings/data`) |
| `/invite/<token>` | Invite link ✅ | Outside the app frame: band, role, inviter, then Sign in to join or Join |
| `/offline` | Offline ✅ | Served by the service worker when a page can't load |

## 3. Cross-Section Connections

| From | To | How |
|------|----|-----|
| Any AI chat | Any built section | Deep-link buttons in AI messages (`link_to_page` tool; only built pages and the Band Profile and Music Manager tabs) ✅ |
| Band Manager | Music Manager data | Catalog summary in context; `list_catalog`, `get_track_stats`, `compare_tracks` tools ✅ |
| Music → Release artwork | Band Profile → Media | The artwork picker lists library images; uploads land in the library too ✅ |
| Music → Catalog / Stats empty states | Music → Spotify / Import | "Link Spotify", "Import stats" buttons ✅ |
| Band Manager ↔ Manager notes | Every Band Manager conversation | Notes are in every chat's context. The AI offers to save new ones (confirm card); the notes panel edits them ✅ |
| Band Manager | Music / Gigs / Finance / Direct / Social | Tool calls create drafts. A result card links to the created item. |
| Band Profile → Media | Social Generator, Direct Compose | Media picker modal reads from the Media Library. Built: the Social post editor's **Add media** picks (or uploads) photos and videos; the generator lets Claude pick from the library ✅ |
| Band Profile → EPK | Direct Promotion, Gigs (booking pitches) | The EPK link is inserted into pitches automatically |
| Music → Release | Direct (Campaign), Social (Generator), Finance (revenue per release) | "Promote this release" action on a release page. Built: **Promote on social** opens Create pre-filled (release hype) ✅ |
| Gigs → Gig | Social (Generator), Direct (Campaign), Finance (per-gig P&L) | "Promote this gig" action. Gig transactions appear in the Ledger. Built: the gig page adds income/costs as ledger entries linked to the gig, shows its P&L, and links to the Ledger filtered to it; ledger entries link back; Overview shows revenue by gig ✅. **Promote on social** opens Create pre-filled (gig promo) ✅; "Plan promotion with the Band Manager" still opens `/manager?prompt=` with the gig described ✅ |
| Gigs → Venues / booking contacts | Direct Promotion → Contacts | Shared contact records (type venue/booker/promoter). Built: venue contacts show in the Contacts CRM, and their contact page links back to the venue ✅ |
| Gigs → Draft pitch | Direct Promotion → campaign | "Save to Direct Promotion" saves the edited pitch as a draft in a "Booking: …" campaign and opens that conversation to send and follow up ✅ |
| Music → Release, Gigs → Gig | Direct Promotion → Campaigns | "Start a press campaign" opens the new-campaign dialog linked to the release or gig (`?new=`) ✅ |
| Gigs → Venue / Gig → "Draft pitch" | Claude + Band Profile + Music + past gigs | AI booking pitch with the EPK link, stats, and past draw at similar venues; copy or open in the mail app ✅ |
| Band Manager | Gigs | Gigs summary in context; `get_gigs`, `get_gig_performance`, `draft_booking_pitch`, and `create_gig` (confirmation card that links to the new gig) ✅ |
| Gigs (played) | Costs & Revenue → Projections | "Use my numbers" fills gigs per month, capacity, sell-through, ticket price, and cost per gig ✅ |
| Social Calendar | Gigs, Music | Gigs and release dates are shown as reference events ✅ |
| Settings → Connections | Music, Social, Direct | Empty states in those sections link to the connection they need |
| Finance → Projections | Band Manager | "Ask the Band Manager about this" opens a new chat with the scenario pre-filled in the message box (`/manager?prompt=`) ✅ |
| Band Manager | Costs & Revenue | Money summary in context; `get_financial_summary`, `run_projection`, and `add_transaction` (confirmation card) ✅ |
| Music → Import ↔ Costs & Revenue → Import | Each other | One wizard: a report's song numbers go to Stats and/or its earnings to the Ledger; both pages list the same imports with Undo ✅ |
| Music → Release | Costs & Revenue | Ledger entries can link to a release; Overview shows revenue by release ✅ |
| Onboarding | Band Profile | Partial profile. A completeness meter on Profile prompts the user to finish. ✅ |
| Band Profile → saved profile + lineup | AI bio writer (Phase 1), all AI personas (Phase 2+) | `buildBandContext()` turns the profile into prompt context ✅ |
| Signed-out visit to any section | `/signin` | Server redirect from the `(app)` layout ✅ |
| Signed in, no band | `/onboarding` | Server redirect from the `(app)` layout ✅ |

## 4. Shared UI Patterns
- **Built (Phase 0):** `Button` (pill: primary, secondary, ghost, danger), `Card` (outlined), `TextField`, `EmptyState`, `ThreeDotLoader`, `NavDots`, `PageHeader`, `Wordmark`, `MadeByCredit`, `CenteredFrame` (sign-in, onboarding, and error pages).
- **Built (Phase 1):**
  - `TextArea`, `Notice` (error, success, and info boxes), and shared field styles.
  - `Modal`: a centered dialog on desktop and a bottom sheet on phones.
  - A **pill tab bar** pattern for section sub-pages (`ProfileTabs`).
  - **Filter chips** with counts (media library).
  - A **two-step delete**: a trash icon, then "Confirm", instead of browser confirm dialogs.
  - A **sticky save bar** on long forms, which sits above the mobile tab bar.
  - `MediaPreview`: image, player, or icon, depending on the media kind.
- **Built (Phase 2):**
  - `ChatPanel` (`src/components/chat/`): streaming messages with Markdown, a three-dot "thinking" indicator, tool cards, confirm/decline buttons, starter prompts, Stop, Retry, and an auto-growing composer (Enter sends, Shift+Enter adds a line). Viewers see the conversation read-only. Used full-page by the Band Manager; the promotion guides will reuse it in a side panel (desktop) or sheet (mobile).
  - **Tool cards:** read tools show as a small chip ("Checked your profile"); `link_to_page` shows a button; write tools show a **confirmation card** with Confirm / Not now. Sending a new message instead skips the action.
  - **Full-height page** pattern (`FULL_HEIGHT_PAGE_CLASSES` in `config/ui_config.ts`) for screens that fill the viewport.
- **Built (Phase 3):**
  - `SectionTabs` (shared pill tabs; `ProfileTabs` now uses it). A tab can stay active on child pages (`activeUnder`).
  - `SelectField` (labeled native select).
  - **Charts** (`src/components/music/charts/Charts.tsx`, Recharts): stacked monthly bars, monthly lines, and HTML ranked bars. Colors come from the theme's `chart1`–`chart8` tokens (a color-blind-checked palette, in both themes). Each series keeps a fixed color slot (a platform's place in config, a compared track's slot), so filtering never repaints the others. Every chart has a legend (2+ series), a hover tooltip, and a "Show as table" view.
  - **Filter row** above charts (metric pills + period select), stored in the URL so views can be linked.
  - **Stat tiles** (label + one big number).
- **Built (Phase 4):**
  - `StatTile` and `ChartCard` moved to `src/components/ui/StatTile.tsx` (shared by Music and Finance).
  - Side-by-side monthly bars (`StackedMonthlyBars stacked={false}`) for measures that don't add up (revenue next to expenses), and a dashed zero line on running totals.
  - Fixed colors: revenue and expenses keep their chart slots on every finance chart.
  - **Slider + number box** inputs (Projections), with `aria-valuetext` in the field's unit.
  - **Responsive data table** pattern: a table from `md` up, a stacked list on phones (Ledger).
  - URL-driven filters through `useQueryParams` (`src/lib/client/useQueryParams.ts`).
  - The chat's write-action confirmation card is now a shared frame (`ActionCard` in `ToolCard.tsx`), used by manager notes and ledger entries.
- **Built (Phase 5):**
  - `MonthCalendar` (`src/components/ui/`): a generic month grid from `sm` up and a day-by-day list on phones. Events have a colored dot, label, detail (read by screen readers), link, and muted style. Prev / next / today controls and an optional "add on this day" button. Helpers in `src/lib/calendar.ts`.
  - `KanbanBoard` (`src/components/ui/`): a generic board. Cards can be dragged between columns, or moved with a menu on each card (keyboard and touch). The caller handles moves optimistically.
  - **Status chips** with tone styles (`GigStatusChip`), and a date block in list rows.
  - The ledger form can be opened with defaults (kind, category, date, gig, currency), used by "Add income / Add cost" on a gig.
  - Confirmation card for `create_gig`, which links to the new gig once it's saved.
- **Built (Phase 6):**
  - `GuidePanel` (`src/components/chat/`): a section's guide chat. "Ask the guide" in the page header opens it; from `lg` up it docks on the right of the content (sticky, viewport height, remembers open/closed), and below `lg` it opens as a sheet. Earlier-chats picker and New chat. It reuses `ChatPanel` (`compact` layout, `onTurnEnd` to reload in place). Social (Phase 7) uses it too.
  - `KanbanBoard` gains `scroll` (fixed-width columns that always scroll sideways, for 6+ columns). `Modal` gains `wide` (a larger dialog for conversations, contact forms, and pickers). `TextField` gains `hideLabel` (screen-reader-only label for search and filter boxes).
  - `ToneChip` (shared status chip styles; `GigStatusChip` and `StageChip` use it) and `LocalDateTime` (a moment shown in the viewer's time zone).
  - **Selection bar** pattern: row checkboxes, select the page, "select all N matching", then an action (Contacts → Add to campaign).
  - **Review queue** pattern: a list of editable drafts, each with its own send / schedule / save controls (campaign → Review drafts).
  - **Step-by-step import** (Contacts → Import CSV): pick a file, match columns, check a preview with reasons rows are left out, then import.
  - Confirmation cards for `add_contact`, `create_campaign`, `add_to_campaign`, and `save_outreach_draft` (shows the email), each linking to what was saved.
- **Built (Phase 7):**
  - `ToneChip` gains a `danger` tone (needs attention, e.g. a post that didn't publish).
  - `useHydrated` (`src/lib/client/`): views that depend on the browser's time zone (the Social calendar, best times, default dates) render after hydration instead of mismatching the server.
  - **Platform identity:** each social platform has a fixed chart color slot, shown as a dot with the platform's name (`PlatformBadge`/`PlatformDot`) on posts, the calendar, connection cards, and charts, so a platform's color never changes.
  - `SocialCalendar`: month and week grids with native drag and drop (a drop target highlights; optimistic move, undone on error), reference chips for gigs and releases, and a phone agenda.
  - `MediaPicker`: multi-select library photos and videos (videos show an icon and file name), upload more, and add them in order; the editor reorders and removes them.
  - **Publish panel** pattern: the actions depend on status and on whether the platform is connected, with a "Post it yourself" path always available.
  - Confirmation card for `save_social_posts`: each post's platform, planned time, title, and caption, linking to the batch once saved.
- **Built (Phase 8):**
  - **`SettingsCard`:** a titled block with an explanation line. The `danger` variant is used for deletes.
  - **`ConfirmButton`:** an inline "Are you sure? Yes / Cancel", for remove, revoke, and disconnect. Deleting a band or account asks you to type the band's name or `DELETE`.
  - **`WelcomeTour`:** a modal with steps, Back/Next/Skip, and dots plus "n of N". It ends with a data-driven checklist.
  - **App frame states:**
    - `(app)/loading.tsx`, a three-dot loader; the sidebar stays usable.
    - `(app)/error.tsx`, an in-frame error with Try again.
    - A **Skip to content** link that targets `<main id="main-content">`.
  - **Accessibility:** native radio inputs styled as cards and chips (theme, tone), with focus shown through `has-[:focus-visible]`. Site-wide reduced motion.
  - **Install app:** a button in Settings → Appearance & app and an item in the account menu, both shown when the browser offers it. iOS gets instructions instead.
  - **`/offline`:** the page the service worker shows without a connection.
- **Confirmation cards:** shown for any AI write action or outbound action (built for manager notes; later phases reuse them).
- **Empty states:** each includes a primary CTA and an "Ask the AI" shortcut.
- **Charts:** a common wrapper with time-range selector, compare toggle, and theme-aware colors (purple and green accents).
- **Calendar:** one component used by Gigs and the Social content calendar (built: `MonthCalendar` for Gigs ✅; Social has its own `SocialCalendar` with month and week views and drag to reschedule ✅).
- **Kanban board:** one component used by the Gigs booking pipeline and Direct Promotion campaigns (built: `KanbanBoard` ✅, both ✅).
