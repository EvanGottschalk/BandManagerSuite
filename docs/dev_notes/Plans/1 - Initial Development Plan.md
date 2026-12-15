# 1 - Initial Development Plan

**Status:** Phases 0–8 built (2026-12-08 to 2026-12-14). None has been tested against a live database yet (see the open items under each phase). Phase 9 is next.
**Created:** 2026-12-07 · **Updated:** 2026-12-14
**Source:** `docs/dev_notes/App Initial Description.md`

---

## 1. Goal

Build the first working version of **BandManagerSuite**, a responsive web app (installable as a PWA) that any band can use to go from just getting started to very successful. Its sections sit in a left sidebar, and AI assistants plus platform APIs handle the repetitive work.

**Brand identity:** BandManagerSuite is a product for any band, and it was made by the band **Night Delay**. Night Delay also builds custom software, and this app comes out of that. The visual style comes from the Night Delay logo, and the app carries a subtle "Made by Night Delay" credit (location set in config). Night Delay is the first band in the app and the source of realistic test data.

Sections in v1:

| # | Section | Core purpose |
|---|---------|--------------|
| 1 | **Band Profile** | Single source of truth about the band: bio, members, genre, links, and media assets. Every AI feature reads from it. |
| 2 | **Band Manager** | Full-screen chat with an expert "band manager" AI that knows the band's profile, music, gigs, stats, and finances. |
| 3 | **Music Manager** | Catalog of releases and tracks, with per-song stats (streams, sales, popularity). |
| 4 | **Gigs** | Shows and booking: calendar, venues, booking pipeline, and per-gig financials. |
| 5 | **Direct Promotion** | Outreach CRM for press, reviewers, blogs, radio, and playlists. AI drafts pitches. Includes a guidance chat. |
| 6 | **Social Media Promotion** | Batch post generation, scheduling and auto-posting, and social analytics. Includes a guidance chat. |
| 7 | **Costs & Revenue** | Expense and income ledger, tables and graphs, and a projections tool. |
| 8 | **Settings** | Account, bands and members, theme (light/dark), connected platforms, AI preferences, notifications. |

---

## 2. Guiding Principles

1. **Config paradigm (non-negotiable).** Every literal value (strings, URLs, colors, flags, labels, prompts, limits) lives in `config/*.ts`. Components only import from config.
2. **Band Profile is the AI's memory.** Each AI surface gets a context bundle built from structured data (profile, catalog, gigs, stats, finances, outreach history). No AI starts without context.
3. **The AI suggests, the user approves.** The AI drafts emails, posts, and plans. Anything that goes outside the app (sending an email, publishing a post) needs explicit approval or an explicit schedule set by the user.
4. **Use real data where it exists and import the rest.** Many key numbers (Spotify per-track streams, DistroKid/CD Baby sales) have no public API. Each one gets CSV import or manual entry as a first-class path, not a fallback.
5. **Responsive from day one.** Every screen is designed for both desktop and mobile layouts, and the app installs as a PWA.
6. **Multi-band.** A user can belong to several bands (a manager running multiple acts). Every query is scoped to the active band.
7. **Keep docs alive.** Each phase updates `App Software Architecture.md`, `App UI Architecture.md`, `App Full Description.md`, and adds or updates a file in `docs/dev_notes/Features/`.

---

## 3. Tech Stack

| Layer | Choice | Why |
|-------|--------|-----|
| Framework | **Next.js (App Router) + TypeScript** | Full stack in one repo (UI, API routes, server actions). |
| Styling | **Tailwind CSS** with CSS variables generated from `config/theme.ts` | Light/dark themes come from config tokens, so no colors are hardcoded. |
| UI primitives | **Radix UI** (headless) with our own styled components | Accessible and unopinionated, so we can match the Night Delay look exactly. |
| Charts | **Recharts** | Responsive, works well with React, and themable from config. |
| Database | **PostgreSQL on Neon** + **Prisma** ORM | Relational data with typed queries. Serverless-friendly. |
| Auth | **Auth.js (NextAuth)** with email magic link + Google | Self-hosted and free. Google OAuth can also grant Gmail send access later. |
| File storage | **Cloudflare R2** (S3-compatible) | Band media assets. No egress fees. |
| AI | **Anthropic Claude API** via `@anthropic-ai/sdk`, with streaming and tool use | Larger model for the Band Manager, smaller model for bulk generation. Model IDs are set in config. The provider is wrapped in our AI service layer. |
| Background jobs | **Inngest** | Works on Vercel's serverless platform without a separate worker server or Redis. Handles scheduled posts, stat syncs, and follow-up reminders. |
| Email sending | **Resend**, plus optional Gmail API (send as the band) | Outreach emails and notifications. |
| Mobile | **Responsive + PWA** (manifest, icons, offline shell) | No app-store builds planned. |
| Testing | **Vitest** (unit), **Playwright** (e2e, port 18000–18099) | |
| Hosting | **Vercel** | |

Dev server port: **18000**.

---

## 4. Visual Design Direction

Based on the Night Delay logo (`docs/dev_notes/Images/Night Delay Logo V2 Black BG.png`):

- **Base palette:** near-black (`~#0A0A0A`) and warm off-white (`~#EFEBE1`). The logo is cream, not pure white. Light mode inverts these.
- **Accents:** purple (primary actions, AI elements, selection) and green (positive metrics, success, revenue). Exact values go in `config/theme.ts`.
- **Shapes:** pill-shaped buttons and tags with thin (1.5–2px) outlines, echoing the logo's rounded-rectangle border. Cards are outlined rather than shadowed.
- **Typography:** a geometric sans in italic for headings, echoing the logo wordmark (candidates: *Outfit*, *Satoshi*, *General Sans*). Regular weight for body text. Fonts are set in config.
- **Motif:** the three dots over the "i" become a reusable element: the AI "thinking" indicator, the loading state, and the sidebar's active-item marker.
- **Feel:** clean, sleek, and futuristic. Generous negative space, subtle glow on purple accents in dark mode, and restrained motion.
- **Branding:** the BandManagerSuite name and its own wordmark come first. A small "Made by Night Delay" credit appears in the sidebar footer and on the sign-in page.

---

## 5. Data Model (initial sketch)

```
User ──< Membership (role: owner|member|viewer) >── Band
Band
 ├─ BandProfile        (name, bio_short, bio_long, genres[], location, formed_year, influences, goals, links{})
 ├─ BandMember         (name, role, instruments[], photo)
 ├─ MediaAsset         (type: photo|logo|video|audio|press_kit|other, url, tags[], caption)
 ├─ Release            (title, type: single|EP|album, release_date, artwork, upc)
 │    └─ Track         (title, isrc, duration, spotify_id, …)
 │         └─ TrackStatSnapshot (platform, date, streams, listeners, popularity, sales, revenue)
 ├─ PlatformConnection (platform, oauth tokens [encrypted], account_id, last_synced_at)
 ├─ PlatformStatSnapshot (platform, date, followers, monthly_listeners, engagement, …)
 ├─ Venue              (name, city, region, country, capacity, address, website, notes)
 ├─ Contact            (name, org, type: press|reviewer|radio|playlist|blog|venue|booker|promoter|label|other,
 │                      email, socials, notes, tags[], venue_id?)
 │    └─ OutreachThread (status: draft|sent|opened|replied|won|lost, campaign_id)
 │         └─ OutreachMessage (direction, subject, body, sent_at)
 ├─ Campaign           (name, goal, release_id?, gig_id?, start/end)
 ├─ Gig                (venue_id, date, doors/set times, set_length, billing: headline|support|co-bill,
 │                      status: inquiry|hold|confirmed|played|cancelled, booking_contact_id?,
 │                      deal: guarantee|door_split|ticket_split|free, fee, ticket_price, capacity,
 │                      tickets_sold, merch_sales, notes)
 ├─ SocialPost         (platforms[], body, media[], status: draft|approved|scheduled|posted|failed,
 │                      scheduled_for, external_ids{}, release_id?, gig_id?)
 ├─ SocialPostMetric   (post_id, date, impressions, likes, comments, shares)
 ├─ Transaction        (kind: expense|revenue, category, amount, currency, date, description, release_id?, gig_id?)
 ├─ Projection         (name, assumptions JSON, created_at)
 └─ ChatThread         (section: band_manager|direct_promo|social_promo, title)
      └─ ChatMessage   (role, content, tool_calls JSON)
```

---

## 6. AI Architecture

One shared **AI service layer** (`src/server/ai/`) serves every chat and generator:

- **Personas.** Each AI surface has its persona and system prompt in `config/ai_prompts.ts`: Band Manager, Direct Promotion Guide, Social Media Guide, and the Post Generator, Pitch Writer, and Bio Writer generators.
- **Context builder.** Assembles a compact, token-budgeted snapshot of the band: profile, recent stats and trends, catalog, upcoming and past gigs, finances summary, outreach pipeline, and upcoming posts. Each persona declares which slices it needs.
- **Tools (function calling).** The AI can act on the app, for example `search_contacts`, `create_outreach_draft`, `generate_post_batch`, `schedule_post`, `get_track_stats`, `get_gigs`, `create_gig`, `add_transaction`, `run_projection`, and `navigate_to(section)`. Tools that write data create drafts or need an in-chat confirmation click.
- **UI guidance.** The guide chats know the UI map from `App UI Architecture.md`, distilled into config, so they can say "click *New Campaign* on the top right" and can emit deep-link buttons.
- **Streaming.** Responses stream to the shared `<ChatPanel>` component.
- **Memory.** Threads are stored per section. The Band Manager also keeps a rolling "manager notes" summary of the band's goals, decisions, and commitments, which is fed back into context.
- **Cost controls.** Per-band monthly token budget and model selection by task, all set in config.

---

## 7. External Platform Integrations

Each platform gets a connector with the same interface (`connect`, `sync`, `capabilities`) in `src/server/integrations/<platform>/`.

| Platform | Read stats | Publish | Notes |
|----------|-----------|---------|-------|
| **Spotify Web API** | Artist followers, popularity, track popularity, catalog | — | Per-track **stream counts are not in the public API**. Use CSV import from Spotify for Artists. |
| **YouTube Data / Analytics API** | Subscribers, views per video | Upload (later) | OAuth. |
| **Instagram Graph API** (Business/Creator account) | Followers, post insights | Posts, reels | Requires a linked Facebook Page. Meta app review is needed for production. |
| **Facebook Pages API** | Page insights | Posts | Same Meta app as Instagram. |
| **TikTok** (Display + Content Posting API) | Profile and video stats | Video posts | App audit is required before posts can be public. |
| **Bandcamp / DistroKid / CD Baby** | — | — | No public stats APIs. Use CSV import (sales and royalty reports) into TrackStatSnapshot and Transaction. |
| **Gmail API / Resend** | Reply detection (Gmail, later) | Outreach emails | |
| ~~X (Twitter)~~ | — | — | **Deferred** (paid API). On the Future Features list. |

Platforms that need app review (Meta, TikTok) will start in development mode, limited to our own test accounts. We should start the review process early because it takes weeks.

---

## 8. Phased Roadmap

Each phase ends with: working feature, tests, a new or updated `Features/` doc, updated architecture/UI/description docs, and a review with you before moving on.

### Phase 0: Foundation ✅ (built 2026-12-08)

> **Where the build differs from this plan** (see `Features/1 - App Foundation (Shell, Theme, Sign-in, Bands).md`):
> - `config/ai_prompts.ts`, `config/integrations.ts`, `config/finance.ts`, and `config/gigs.ts` are deferred to the phases that first use them. Added instead: `config/copy.ts` (all UI text), `config/fonts.ts` (next/font), `config/auth.ts`, and `config/demo_data.ts`.
> - The Table, Chart wrapper, Calendar, and Modal components are deferred to their first consumers (Phases 3, 3, 5, and 1). Phase 0 built Button, Card, TextField, EmptyState, ThreeDotLoader, and NavDots.
> - "Create or join band" is currently create-only. Joining by invite moves to Phase 8 (Settings → Bands & Members).
> - The top bar has no page title (each page has its own header). The theme picker is in the account menu.
> - Route protection happens on the server in the `(app)` layout, not in a proxy/middleware.
> - **Open item:** sign-in, onboarding, band switching, and theme saving have not been tested against a live database yet (no local Postgres could be started in this session). Typecheck, lint, 24 unit tests, production build, and a dev-server smoke test all pass.

- Scaffold Next.js + TypeScript + Tailwind at the repo root (`src/`), with ESLint and Prettier, and the dev server on port 18000.
- Set up the config layer: `config/theme.ts` (light and dark tokens), `config/ui_config.ts`, `config/navigation.ts` (sidebar sections, labels, icons, routes), `config/site_metadata.ts` (including the "Made by Night Delay" credit), `config/ai_prompts.ts`, `config/integrations.ts`, `config/external_links.ts`. Add a lint rule or check that flags hardcoded color hex values and user-facing strings in `src/components` and `src/app`.
- Build the theme system: CSS variables generated from config, light/dark toggle, and saved preference.
- Build the app shell: collapsible left sidebar on desktop, bottom tab bar plus "More" drawer on mobile, top bar with **band switcher** and user menu, and the logo with the Night Delay credit.
- Set up Neon Postgres, Prisma, and Auth.js. Onboarding flow: create account, then create or join a band. Membership roles.
- Create `.env.example` with all Phase 0 variables (you'll be told which ones were added).
- Build the shared components: Button (pill), Card (outlined), Table, Chart wrapper, Modal, Form fields, EmptyState, ThreeDotLoader, Calendar.
- Seed script with Night Delay as the demo band.

### Phase 1: Band Profile ✅ (built 2026-12-08)

> **Where the build differs from this plan** (see `Features/2 - Band Profile (Details, Lineup, Media, EPK, AI Bio).md`):
> - The section has three tabs: Details (`/profile`), Members (`/profile/members`), Media (`/profile/media`). The completeness meter and EPK controls sit beside the details form.
> - Profile gained `tagline`, `contactEmail` (shown on the EPK), and `epkPublished`. The band name is editable on the Details tab.
> - Storage has a driver layer: **R2** for production and a **local** driver (files in `.data/uploads`, HMAC-signed URLs) for development only, so the media library can be tested without a Cloudflare account. Uploads go straight from the browser to storage with signed URLs; large files never pass through server functions.
> - The EPK is opt-in: an owner publishes it, and it lives at `/epk/<band slug>`. Media appear on it only when marked "Include in press kit".
> - Lineup members are a separate model (`BandMember`) from app users (`Membership`). Member photos are deferred.
> - The AI layer is minimal (`src/server/ai/`: client, band-context builder, bio writer). Phase 2 grows it into the full service (streaming, tools, token budgeting).
> - Not built: image thumbnails (images display at original size, scaled by CSS), seeking in audio/video under the local driver (no HTTP range support), per-user AI rate limits (Phase 9).
> - **Open item:** like Phase 0, nothing here has been tested against a live database, R2, or the Anthropic API yet. Typecheck, lint, 49 unit tests, production build, and a route smoke test pass.

- Profile form: bio (short and long), genres, location, influences, goals, and links.
- Members: CRUD.
- Media library: upload to R2, tag, caption, preview, download. Supports photos, logos, audio, video, and PDFs (press kit).
- "Profile completeness" meter. The AI depends on this data, so we nudge users to fill it in.
- AI assist: "Write my bio" or "Tighten my bio" (first use of the AI service).
- Auto-generated **EPK** (electronic press kit) page, shareable by public link, built from profile and media. Used by Direct Promotion and Gigs (booking pitches).

### Phase 2: AI Core + Band Manager ✅ (built 2026-12-09)

> **Where the build differs from this plan** (see `Features/3 - Band Manager (AI Chat, Tools, Manager Notes).md`):
> - Streaming uses a route handler (`/api/ai/chat`) that sends newline-delimited JSON events, not a server action.
> - Band Manager tools so far: `get_profile_gaps`, `list_media`, `link_to_page` (the plan's `navigate_to`), and one write tool, `save_manager_note`, which shows the confirmation-card flow. Domain tools arrive with their sections (Phases 3–7).
> - "Manager notes" are separate notes (goal / decision / commitment / insight) rather than one rolling summary. The AI offers to save them (confirm card), and the band edits them in a notes panel.
> - Threads are shared by everyone in the band. Viewers can read but not chat.
> - Token budgeting is a per-band monthly allowance logged in `AiUsage`, with a usage meter in the thread column. "Token-budgeted context" is a character cap on history plus fixed caps on notes and media rows.
> - Thinking blocks are not stored or replayed (the system context changes between turns).
> - Added `BUILT_THROUGH_PHASE` in `config/navigation.ts`, so the AI knows which sections exist yet.
> - **Open item:** not tested against a live database or the Anthropic API. Typecheck, lint, 70 unit tests, production build, and a route smoke test pass.

- AI service layer: Anthropic client, streaming, context builder, tool registry, and token budgeting.
- `<ChatPanel>` component: streaming messages, markdown, tool-result cards, confirmation buttons, suggested prompts, and thread history. Reused by three sections.
- **Band Manager** section: full-screen chat, thread list, and "manager notes" memory. Starter prompts such as "What should I focus on this month?" and "Build me a 90-day release plan".
- Band Manager tools are read-only at first, and gain write tools as the other sections ship.

### Phase 3: Music Manager ✅ (built 2026-12-10)

> **Where the build differs from this plan** (see `Features/4 - Music Manager (Catalog, Stats, CSV Import, Spotify).md`):
> - **Spotify sync is catalog-only in practice.** Spotify's February 2026 Development Mode changes removed artist followers/popularity and track/album popularity, removed the batch endpoints, and capped search at 10 results. The sync imports releases, tracks, artwork, UPCs, and ISRCs (one lookup per track), and stores followers/popularity only if Spotify sends them (apps with extended access). Streams come from CSV imports.
> - The Spotify link needs no user sign-in (Client Credentials, public catalog data), so there are no OAuth tokens to encrypt yet.
> - The CSV importer uses column mapping with presets (header-name guesses you can correct), a check step before saving, and Undo per import. Stats are stored per track, platform, day or month, and source; when sources overlap for the same month, one wins by priority instead of adding up.
> - Hand entry of numbers per track and month was added (Plan §2.4 "manual entry as a first-class path").
> - Artwork is a media-library image (picked or uploaded from the release page) or Spotify's image.
> - Revenue totals use one currency (`DEFAULT_CURRENCY`, USD); other currencies are listed as "not included" until Phase 4 adds conversion.
> - The Band Manager also got `list_catalog` and a catalog summary in its context, besides `get_track_stats` and `compare_tracks`.
> - Added `recharts` and `inngest` (v4). Shared: `SectionTabs`, `SelectField`, chart components, and 8 chart color tokens in `config/theme.ts`.
> - Not built: per-track pages (a track's chart icon opens Stats with it compared instead), listeners/saves metrics, artist-level stats from CSV (Spotify for Artists audience timeline), demo releases in the seed (nothing about Night Delay is invented).
> - **Open item:** not tested against a live database, Spotify, Inngest, or the Anthropic API. Typecheck, lint, 99 unit tests, production build, and a route smoke test pass.

- Catalog CRUD (releases and tracks) with artwork.
- Spotify connection: search and link the artist, then sync catalog, followers, and popularity on a daily Inngest job.
- CSV importers for Spotify for Artists, DistroKid, Bandcamp, and a generic template.
- Track and release stats views: streams over time, by platform, and a comparison between tracks.
- Band Manager tools: `get_track_stats`, `compare_tracks`.

### Phase 4: Costs & Revenue ✅ (built 2026-12-10)

> **Where the build differs from this plan** (see `Features/5 - Costs & Revenue (Ledger, Overview, Projections).md`):
> - Tabs: Overview (`/finance`), Ledger, Projections, Import. Transaction kinds are `expense` and `revenue`.
> - **Currencies:** every entry keeps its own amount and currency plus a `baseAmount` in the base currency (USD, `DEFAULT_CURRENCY`). Other currencies are converted at the Frankfurter reference rate for the entry's date (or a rate the user types). There's no per-band base currency yet (Phase 8 Settings).
> - **Royalty import reuses the Music import wizard.** One upload can save song numbers to Stats and/or earnings to the Ledger. Earnings become one revenue entry per month, store, release, and currency, keyed so re-importing replaces them; Undo removes them.
> - **Projections model:** listeners grow by organic % plus ad spend ÷ ad cost per listener; streaming = listeners × streams per listener × payout; gigs × capacity × sell-through give ticket (your share) and merch revenue; costs = ads + per-gig costs + merch cost + fixed + one-time (month 1). "Use my numbers" fills fixed costs, ad spend, listeners, and payout from the last 6 full months. "Stream-to-fan conversion" became "streams per listener". "Gigs per month" defaults come from Gigs in Phase 5.
> - "Ask the Band Manager about this" opens a new chat with the scenario pre-filled (`/manager?prompt=`); the user sends it.
> - Revenue by gig was a placeholder until Phase 5 (now built).
> - Not built: a general bank-statement CSV import (only royalty/sales reports), recurring entries, receipts/attachments, CSV export (Phase 8 data export), budgets.
> - **Open item:** not tested against a live database, the exchange-rate service from the server, or the Anthropic API. Typecheck, lint, 120 unit tests, production build, and a route smoke test pass.

- Transaction ledger: add, edit, filter, and categorize. Categories are set in `config/finance.ts`, such as recording, mixing/mastering, merch, ads, travel, gear; and streaming, sales, merch, gigs, licensing.
- Dashboards: monthly spend vs. earnings, by category, net over time, revenue per release, and revenue per gig (filled in once Phase 5 ships).
- **Projections tool.** Scenario builder with sliders and inputs for fan acquisition rate, stream-to-fan conversion, per-stream payout, merch attach rate, gigs per month, ticket price and sell-through, and ad spend. Shows projected revenue, costs, and break-even month, and saves and compares scenarios side by side. Defaults are set in config.
- CSV import of royalty statements creates transactions automatically.
- Band Manager tools: `add_transaction`, `run_projection`, `get_financial_summary`.

### Phase 5: Gigs ✅ (built 2026-12-12)

> **Where the build differs from this plan** (see `Features/6 - Gigs (Shows, Calendar, Pipeline, Venues, Booking Pitches).md`):
> - Tabs: Shows (`/gigs`, upcoming/past list), Calendar, Pipeline, Venues; plus a page for each gig and venue.
> - **Merch sales and the actual payout are ledger entries linked to the gig**, not fields on the gig, so money has one source of truth. The gig page adds them with the gig pre-filled and shows income, costs, and net.
> - Times (load-in, doors, set) are venue-local "HH:MM" text; no time zones yet.
> - A gig's venue is optional, and a new venue can be typed right in the gig form. The `Contact` model is created now (all types, shared with Phase 6), but the UI only offers booking contacts.
> - **"Promote this gig" opens the Band Manager** with the gig described (`/manager?prompt=`) until the Social post generator exists (Phase 7).
> - Booking pitches are drafted (page dialog, or the `draft_booking_pitch` tool in chat) and copied or opened in the mail app. Sending and follow-ups come with Phase 6.
> - "Use my numbers" in Projections now also fills gigs per month, capacity, sell-through, ticket price, and cost per gig from played gigs.
> - The month calendar and Kanban board are generic components (`components/ui`) for reuse in Phases 6 and 7.
> - **Open item:** not tested against a live database or the Anthropic API. Run `npm run db:migrate -- --name gigs`. Typecheck, lint, 137 unit tests, production build, and a route smoke test pass.

- **Venues:** CRUD with location, capacity, and notes. Linked booking contacts, shared with the Direct Promotion contact list (type `venue`, `booker`, `promoter`).
- **Gig calendar and list:** month and list views, upcoming vs. past, and status chips (inquiry → hold → confirmed → played or cancelled).
- **Booking pipeline:** Kanban by status. The AI drafts booking pitches to venues and bookers using the EPK, recent stats, and past draw at similar venues.
- **Gig detail:** schedule (load-in, doors, set time and length), deal terms, tickets sold, merch sales, notes. Gig expenses and income are recorded as Transactions linked to the gig, so they show in Costs & Revenue automatically, along with per-gig profit and loss.
- **Cross-links:** "Promote this gig" opens the Social generator with the gig preloaded, and gigs feed the Projections tool's "gigs per month" defaults from history.
- Band Manager tools: `get_gigs`, `create_gig`, `draft_booking_pitch`, `get_gig_performance`.

### Phase 6: Direct Promotion ✅ (built 2026-12-14)

> **Where the build differs from this plan** (see `Features/7 - Direct Promotion (Contacts, Campaigns, AI Pitches, Sending, Guide).md`):
> - Tabs: Campaigns (`/promotion/direct`), Contacts, Follow-ups; plus a page for each campaign and contact, and Contacts → Import CSV.
> - **Sending is through Resend only.** It is on when `OUTREACH_FROM_EMAIL` (an address on a domain verified in Resend) and a Resend key (`OUTREACH_RESEND_KEY`, or the sign-in key `AUTH_RESEND_KEY`) are set. Emails go out from the band's name; Reply-To and a BCC copy go to the band's profile contact email, which is required to send. The cap is 50 emails per band per day. **Gmail (OAuth) is deferred** (Google's sensitive-scope review, plus encrypted token storage in Phase 9). Without sending set up, every email can be opened in the user's mail app and marked as sent.
> - **Replies are logged by hand** ("Log a reply"). Detecting replies automatically needs inbound email (Future list).
> - **The AI never sends email.** Chat tools save drafts (after the user confirms); sending is always the user's click or schedule.
> - Follow-up reminders are a date on each conversation, set automatically when an email goes out (7 days after a pitch, 10 after a follow-up, none after 2 follow-ups). Scheduled sends run from an Inngest cron every 10 minutes and are canceled if the person replies, the stage closes, or they're marked do-not-contact.
> - Batch drafting writes one AI email at a time, with progress and a stop button; each draft is then reviewed in the campaign's Review drafts view.
> - One `Contact` model is shared with Gigs: venue booking contacts appear in the CRM. Contacts gained genres, location, and a do-not-contact flag. Duplicate emails are refused in app code.
> - **Booking pitches from Gigs can be saved to Direct Promotion** (a "Booking: …" campaign for the gig or venue) to be sent and followed up there. Release and gig pages have "Start a press campaign".
> - The guide chat is a reusable side panel (docked from `lg` up, a sheet on smaller screens) for Phase 7's Social guide too.
> - **Open item:** not tested against a live database, the Anthropic API, or Resend. Run `npm run db:migrate -- --name direct_promotion`. Typecheck, lint, 155 unit tests, production build, and a route smoke test pass.

- Contacts CRM: add, import (CSV), tag, filter by type, genre fit, and region.
- Campaigns: tied to a release, gig, or goal, with a pipeline board (Kanban): To pitch → Pitched → Followed up → Replied → Won/Lost.
- AI pitch writer: personalized pitch per contact using the profile, release, EPK link, and the contact's notes. Supports batch drafting with per-email review.
- Sending through Resend or Gmail (OAuth). Follow-up reminders and optional scheduled follow-ups, run as Inngest jobs.
- **Direct Promotion Guide chat** in a side panel. Teaches the outreach process and how to use this UI, and can run tools.

### Phase 7: Social Media Promotion ✅ (built 2026-12-14)

> **Where the build differs from this plan** (see `Features/8 - Social Media Promotion (Posts, Generator, Calendar, Publishing, Analytics, Guide).md`):
> - Tabs: Posts (`/promotion/social`: Upcoming, Needs review, Posted, Failed), Calendar, Create, Analytics, Connections; plus a page for each post.
> - **One post per platform**, grouped by a `batchId`, instead of one post with a list of platforms. Each platform needs its own caption, media, and title rules, and publishes and fails on its own.
> - **Instagram connects through Instagram Login** (Business/Creator accounts, no Facebook Page needed). Facebook connects a Page (picker when there are several). YouTube uses Google OAuth; TikTok uses Login Kit and the Content Posting API.
> - **OAuth tokens are encrypted at rest now** (AES-256-GCM, `TOKEN_ENCRYPTION_KEY`), moved up from Phase 9.
> - **Platforms download media from the app** through short-lived signed links on our own domain, so publishing photos needs the app on a public https address (`APP_PUBLIC_URL`). YouTube and TikTok videos are streamed from storage.
> - **Retries only when nothing can have been posted** (rate limits, errors before the publish call), using a lease and an attempt count on each post; Inngest's own retries are off for publishing. A failed post shows the reason, an alert appears on every Social page, and **Try again** / **Post now** run one step immediately.
> - **Every post can be posted by hand:** Plan for a time (a calendar reminder), Copy caption, download the files, Mark as posted, and Log numbers. Without any platform keys, the whole section still works this way.
> - Platform review limits apply until each app is approved: TikTok posts are private until TikTok's audit, YouTube uploads private until Google verification, and other people's Facebook/Instagram accounts need Meta App Review. TikTok videos over 64 MB must be posted by hand (no chunked upload yet).
> - **The AI never publishes or schedules.** The generator and the chat save drafts (the chat after the user confirms); people approve, schedule, and publish.
> - Analytics: follower lines per platform with "at this pace" (a straight line through the last 90 days), engagement by month, top posts, best days and times (in the viewer's time zone), and what works by kind of post, goal, and platform. Facebook views aren't read (Meta deprecated those metrics). Numbers sync daily only for posts the app published; others are logged by hand.
> - Calendar drag moves a post to another day at the same time; phones get an agenda list instead of dragging.
> - Gig and release pages have **Promote on social** (opens Create pre-filled). The gig page also keeps "Plan promotion with the Band Manager".
> - **Open item:** not tested against a live database, the Anthropic API, or any platform API. Run `npm run db:migrate -- --name social_promotion`. Typecheck, lint, 182 unit tests, production build, and a route smoke test pass.

- Platform connections: Instagram, Facebook, YouTube, TikTok.
- **Batch post generator:** pick a goal (release hype, gig promo, behind-the-scenes), platforms, count, and tone. The AI generates drafts with platform-specific formats and lengths, and you attach media from the media library.
- Content calendar: month and week views, drag to reschedule, and an approval queue. Gigs and releases are shown as reference events on the calendar.
- Scheduler: an Inngest job publishes at the scheduled time, with retries, failure alerts, and a "post now" option.
- Analytics: follower growth per platform, engagement by post, best time to post, and top-performing content types. Comparison charts and simple trend projections.
- **Social Media Guide chat** in a side panel.

### Phase 8: Settings, PWA, Polish ✅ (built 2026-12-14)

> **Where the build differs from this plan** (see `Features/9 - Settings, Installable App & Polish (Account, Members, Invites, AI, Notifications, Data, PWA, Tour).md`):
> - **Settings tabs:** Account, Band & members, Appearance & app, Connections, AI, Notifications, Data, each its own page under `/settings`.
> - **Invites are one-time links:**
>   - Only a hash is stored, and the link expires in 7 days.
>   - They're emailed when email is set up; otherwise they're copied by hand.
>   - Anyone with the link can join; the email is informational.
>   - Sign-in now honors a safe `?next=` so the invite opens again after signing in.
> - **Ownership rules:** a band always keeps an owner. Account deletion removes bands where you're the only member, and is blocked while you're the only owner of a band with others in it. Band deletion requires typing the name.
> - **AI preferences:**
>   - A band-wide **writing voice** (tone plus style notes) goes into every AI prompt: bios, pitches, posts, and chat.
>   - Owners can **lower** the monthly allowance, not raise it above the config default.
>   - Usage is shown by feature, by person, and over six months.
> - **Notifications:**
>   - Six events, with per-person, per-band push and email choices.
>   - Web push uses VAPID (`web-push`). Email goes through Resend (`NOTIFY_FROM_EMAIL`).
>   - A `NotificationLog` keeps any event from notifying twice. A daily digest at 08:00 UTC sends follow-ups due and tomorrow's gigs.
>   - There's no in-app inbox (Future list).
> - **Connected platforms in Settings** are an overview. Status, sync, and disconnect are available there; connecting stays in the section that owns each platform.
> - **Data export:** a full JSON file plus five CSVs (formula-safe). Tokens and media files are never included.
> - **PWA:**
>   - Icons are drawn at request time from theme config; there are no image files.
>   - The service worker is served from config at `/sw.js` and only registered in production builds.
>   - Pages load from the network first with an offline fallback; build files load from the cache first; `/api/` is never touched.
>   - Install buttons appear in Settings and the account menu, with iOS instructions.
> - **Onboarding tour:**
>   - A welcome modal walks through every section and ends with a getting-started checklist built from the band's data. There's no spotlight overlay.
>   - It shows once, and Settings → Account can show it again.
> - **Polish:**
>   - Loading and error states inside the app frame, a skip link, and site-wide reduced motion.
>   - Native radio inputs for the pickers.
>   - A light performance pass, with no bundle measurements (Phase 9).
> - **Open item:** not tested against a live database, real push services, or Resend.
>   - Run `npm run db:migrate -- --name settings_pwa`.
>   - Typecheck, lint, 201 unit tests, the production build, and a route smoke test pass.

- Settings: account, bands and membership (invite, roles), theme, connected platforms (connect, disconnect, sync status), AI preferences (tone, monthly budget), notifications, and data export.
- PWA: manifest, icons, offline shell, add to home screen, and web push notifications where supported.
- Accessibility pass, performance pass, error and empty states, and an onboarding tour.

### Phase 9: Hardening and Launch Prep
- Rate limiting and audit logging for outbound actions. (OAuth tokens are already encrypted at rest since Phase 7.)
- Playwright e2e for the core flows, plus load checks on the AI endpoints.
- Error monitoring (e.g., Sentry) and production environment setup on Vercel.
- Submit Meta and TikTok app reviews early (start during Phase 7 at the latest).

---

## 9. Decisions (answered 2026-12-08)

| # | Question | Decision |
|---|----------|----------|
| Q1 | Mobile scope | **Responsive web + PWA.** No app-store builds planned. (The "games" entry in the initial description was a mistake and is being removed.) |
| Q2 | Single or multiple bands per account | **Multi-band**, with a band switcher and membership roles. |
| Q3 | Database / auth / hosting | **Neon Postgres + Prisma + Auth.js on Vercel**. R2 for storage, Inngest for jobs. |
| Q4 | Web3 | **Not in v1.** On the Future Features list. |
| Q5 | Gigs | **Its own sidebar section** (Phase 5). |
| Q6 | LLM provider | **Claude.** |
| Q7 | X (Twitter) | **Deferred.** |
| Q8 | Branding | **BandManagerSuite for any band**, made by Night Delay. Night Delay's logo sets the style, with a "Made by Night Delay" credit. |

---

## 10. Documentation Deliverables (this planning step)

- ✅ `Plans/1 - Initial Development Plan.md` (this file)
- ✅ `App Software Architecture.md`
- ✅ `App UI Architecture.md`
- ✅ `App Full Description.md`
- ✅ `App Future Features To-do List.md`
- ✅ `Features/1 - App Foundation (Shell, Theme, Sign-in, Bands).md` (Phase 0)
- ✅ `Features/2 - Band Profile (Details, Lineup, Media, EPK, AI Bio).md` (Phase 1)
- ✅ `Features/3 - Band Manager (AI Chat, Tools, Manager Notes).md` (Phase 2)
- ✅ `Features/4 - Music Manager (Catalog, Stats, CSV Import, Spotify).md` (Phase 3)
- ✅ `Features/5 - Costs & Revenue (Ledger, Overview, Projections).md` (Phase 4)
- ✅ `Features/6 - Gigs (Shows, Calendar, Pipeline, Venues, Booking Pitches).md` (Phase 5)
- ✅ `Features/7 - Direct Promotion (Contacts, Campaigns, AI Pitches, Sending, Guide).md` (Phase 6)
- ✅ `Features/8 - Social Media Promotion (Posts, Generator, Calendar, Publishing, Analytics, Guide).md` (Phase 7)
- ✅ `Features/9 - Settings, Installable App & Polish (Account, Members, Invites, AI, Notifications, Data, PWA, Tour).md` (Phase 8)
- ⏳ More `Features/*.md` files as each feature is built
