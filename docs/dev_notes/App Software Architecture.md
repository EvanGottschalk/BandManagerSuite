# App Software Architecture

> **Status:** Phase 0 (foundation), Phase 1 (Band Profile), Phase 2 (AI core + Band Manager), Phase 3 (Music Manager), Phase 4 (Costs & Revenue), Phase 5 (Gigs), Phase 6 (Direct Promotion), Phase 7 (Social Media Promotion), and Phase 8 (Settings, PWA, polish) are built. ✅ marks what exists, and anything unmarked is still the target design from `Plans/1 - Initial Development Plan.md`. Per-feature technical detail lives in `docs/dev_notes/Features/`.

## 1. High-Level Overview

```
┌────────────────────────────────────── Client (browser / installed PWA) ────────────────────────────────┐
│ Next.js App Router pages + React components  ←  config/*.ts (theme, copy, nav, ui sizing)              │
│ Shared: AppShell (Sidebar/TabBar), ChatPanel, Charts, Tables, Forms                                    │
└───────────────────────────────┬────────────────────────────────────────────────────────────────────────┘
                                │ Server Actions / Route Handlers (streaming for AI)
┌───────────────────────────────▼────────────────────────────────────────────────────────────────────────┐
│ Server (Next.js, Node runtime)                                                                         │
│  ├─ src/auth.ts                Auth.js config ✅                                                        │
│  ├─ src/server/auth/*          session helpers, band access guard, sign-in actions ✅                   │
│  ├─ src/server/<domain>/*      business logic per section (bands ✅, theme ✅, profile ✅, music ✅,      │
│  │                             finance ✅, gigs ✅, outreach ✅, social ✅, settings ✅, notify ✅)        │
│  ├─ src/server/ai/*            Claude client, personas, context builder, tool registry, budgeting ✅    │
│  ├─ src/server/integrations/*  spotify ✅ (social connectors live in server/social/platforms ✅)         │
│  ├─ src/server/jobs/*          Inngest functions (Spotify sync, outreach sends, post publishing ✅)     │
│  └─ src/server/db/client.ts    Prisma client ✅                                                         │
└───────┬───────────────────────┬───────────────────────────┬───────────────────────────┬────────────────┘
        │                       │                           │                           │
 Neon PostgreSQL         Cloudflare R2            Anthropic API           Platform APIs + Email
                                                                          (+ Inngest for jobs)
```

## 2. Versions (pinned 2026-12-08)

| Package | Version | Note |
|---------|---------|------|
| next | 16.5.1 | Turbopack. `middleware.ts` is now `proxy.ts` (not used). `next lint` was removed, so lint runs `eslint .` |
| react / react-dom | 19.3.1 | |
| typescript | 6.0.3 | `eslint-config-next` 16 requires a version below 6.1, so not TS 7 |
| tailwindcss | 4.3 | CSS-first config (`@theme` in globals.css), no tailwind.config |
| prisma / @prisma/client | 7.10.1 | Stable (`latest` on npm is an 8.0 RC). New `prisma-client` generator, `prisma.config.ts`, and a driver adapter (`@prisma/adapter-pg`) |
| next-auth | 5.0.0-beta.32 | Auth.js v5. Still tagged beta, but it's the line that supports Next 16 |
| eslint | 10 | Flat config |
| vitest | 5.1 | |
| @anthropic-ai/sdk | 1.18 | Claude API (bio writer, Band Manager chat). Model + effort in `config/ai.ts` |
| react-markdown + remark-gfm | 10 / 4 | Renders AI chat replies (no raw HTML, images dropped) |
| @aws-sdk/client-s3 + s3-request-presigner | 3.x | Cloudflare R2 through its S3-compatible API |
| recharts | 3.11 | Music Manager charts (colors from the theme's `chart1`–`chart8` tokens) |
| inngest | 4.27 | Background jobs. v4 API: triggers go inside the function options (`triggers: [{ cron }]`) |
| web-push | 3.6 | Web push notifications (VAPID signing and payload encryption), Phase 8 |

Next.js 16 ships its own docs at `node_modules/next/dist/docs/`. Check them before relying on older Next.js knowledge. `next dev` also writes an `AGENTS.md` pointing there.

Known audit warning: `npm audit` reports a high-severity ReDoS in `effect`, pulled in by the **Prisma CLI** (a dev tool, not runtime code). The only "fix" downgrades Prisma to 6, so we're waiting for a Prisma patch instead.

## 3. Repository Layout

```
/config                     All literal values (Config Paradigm). Imported via the "@config/*" alias. ✅
  theme.ts                  Color tokens (dark/light), shape tokens, theme cookie/default/media queries ✅
  fonts.ts                  next/font setup (requires literal options, so it lives in config) ✅
  ui_config.ts              Layout sizes, loader timing, icon sizes, form limits, sidebar cookie ✅
  navigation.ts             Sections: label, route, icon, group, mobile placement, description, phase ✅
  copy.ts                   All user-facing UI text ✅
  auth.ts                   Auth routes, provider ids, email "from" ✅
  site_metadata.ts          Title, description, wordmark, "Made by Night Delay" credit ✅
  external_links.ts         Outbound links (NIGHT_DELAY_URL) ✅
  demo_data.ts              Seed data ✅
  band_profile.ts           Profile tabs, link platforms, form limits, completeness checks, EPK ✅
  media.ts                  Media kinds, MIME types, size limits, signed-URL TTLs, storage drivers ✅
  ai.ts                     Model id, refusal fallback, per-task effort / max tokens, token budget, chat limits ✅
  ai_prompts.ts             Prompt text: bio writer, Band Manager persona, starter prompts, tool descriptions ✅
  music.ts                  Music tabs, release types, stat platforms/sources/metrics/ranges, CSV import presets ✅
  integrations.ts           Spotify API endpoints and limits, Inngest app id, job events and schedules ✅
  finance.ts                Finance tabs, transaction categories, currencies, exchange-rate API, ledger limits, Projections inputs/defaults ✅
  gigs.ts                   Gigs tabs/routes, statuses, billing, deal types, limits, URL params, calendar/pipeline settings, pitch settings ✅
  contacts.ts               Contact types (shared with Direct Promotion), booking types, contact limits ✅
  outreach.ts               Direct Promotion routes/tabs, campaign goals, stages, follow-up rules, Resend settings, limits, URL params, CSV import fields, pitch settings ✅
  social.ts                 Social routes/tabs/params, platform rules, goals, tones, statuses, limits, generator/calendar/publishing/analytics settings, OAuth endpoints and scopes ✅
  settings.ts               Settings tabs/routes, roles, invite limits, AI tones and allowance limits, notification events/defaults, export files, tour steps ✅
  pwa.ts                    Manifest values, icon routes/sizes/style, service worker route/cache/rules, push defaults ✅
  EXAMPLE - *.ts            Reference files from another project (excluded from TS/lint)
/src
  /app                      Routes (see App UI Architecture.md) ✅
    (app)/                  Signed-in, band-scoped sections, wrapped in AppShell ✅
    epk/[slug]/             Public press kit (no sign-in) ✅
    api/storage/local/      Dev-only file server for the local storage driver ✅
    api/ai/chat/            Streaming chat endpoint (NDJSON) ✅
    api/inngest/            Inngest serve endpoint (background jobs) ✅
    api/export/             Settings → Data downloads (JSON / CSV, members and owners) ✅
    invite/[token]/         Invite links (outside the app frame) ✅
    offline/                Offline page served by the service worker ✅
    manifest.ts, sw.js/, pwa-icon/[size]/, apple-icon.tsx   PWA manifest, service worker, generated icons ✅
    api/social/             Social sign-in start (connect/[platform]), OAuth callback (callback/[platform]), signed media links for platforms (media/[token]/[name]) ✅
  /components               ui/, brand/, shell/, sections/, onboarding/, profile/, media/, chat/, manager/, music/, finance/, gigs/, outreach/, social/, settings/, pwa/ ✅ (no literals, enforced by lint). ui/ includes the generic MonthCalendar, KanbanBoard, ToneChip, and LocalDateTime; chat/ includes the reusable GuidePanel
  /server                   Server-only code: auth/, bands/, theme/, db/, profile/, members/, media/, storage/, ai/, notes/, music/, finance/, gigs/, outreach/, social/, settings/, notify/, crypto/, integrations/, jobs/ ✅
  /lib                      Shared pure helpers: theme/css, slug, genres, navigation, metadata, cn, format, calendar, media, settings, profile/, ai/, music/, finance/, gigs/, outreach/, social/, pwa/ (icon mark, service worker source), client/ (dom, useQueryParams, useHydrated, pwa) ✅
  /generated/prisma         Generated Prisma client (gitignored, created by `npm install`)
  auth.ts                   Auth.js entry point ✅
/prisma                     schema.prisma, seed.ts ✅ (migrations/ is created when you first run db:migrate)
/tests                      Vitest unit tests ✅
/docs/dev_notes             Documentation
```

## 4. Key Subsystems

### 4.1 Config & Theming ✅
- `config/theme.ts` holds the `dark` and `light` color token sets plus shape tokens. `src/lib/theme/css.ts` emits them as `--bms-*` CSS variables in a `<style>` tag in the root layout. `globals.css` maps them onto Tailwind color names. Layout sizes from `ui_config.ts` are emitted the same way (e.g. `w-(--bms-sidebar-width)`).
- Theme preference is saved in a `bms-theme` cookie, which the server reads to set `<html data-theme>`, so there's no flash. It's also saved to `User.themePreference`. "System" follows the OS through a CSS media query.
- **Lint enforcement** (`eslint.config.mjs`, applies to `src/app` and `src/components`):
  - Fails on hex, rgb, and hsl color literals, and on Tailwind arbitrary hex colors like `bg-[#123456]`
  - Fails on `http(s)://` URLs
  - Fails on raw JSX text (`react/jsx-no-literals`)
- **Convention.** Tailwind utility classes for spacing and layout (`px-4`, `gap-3`) are allowed in components. Colors must use theme tokens, and component-specific sizes and timings go in `ui_config.ts`. Developer-facing strings (error class names, log text) may stay in server code. Anything a user sees goes in config.

### 4.2 Auth & Tenancy ✅
- Auth.js v5 with the Prisma adapter and **JWT sessions**. Providers are enabled by env vars: Google, Resend magic link, and a dev-only Credentials login (never in production builds).
- Protection happens on the server in `src/app/(app)/layout.tsx` through `getBandContext()`. There's no proxy/middleware.
- Tenancy: `User ──< Membership(role) >── Band`. `User.activeBandId` selects the band the UI is scoped to. All band-scoped data access goes through `requireBandAccess(userId, bandId, minRole)` (roles rank owner > member > viewer).
- Server actions call `authorizeBand(bandId, minRole)` (`src/server/auth/guard.ts`), which returns null instead of throwing, so the action can show a friendly error. Every record lookup is also filtered by `bandId`.
- Full details: `Features/1 - App Foundation (Shell, Theme, Sign-in, Bands).md`.

### 4.3 AI Service (`src/server/ai`) ✅
- Every request uses `claude-opus-5-5` with a per-task `effort` (`AI_TASKS` in `config/ai.ts`) and the server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`). Code checks `stop_reason` (`refusal`, `max_tokens`) before using a reply.
- `client.ts`: a lazy Anthropic client plus `aiErrorMessage()`, which maps SDK errors to user text.
- `context.ts`: `buildBandContext()`, the profile and lineup as plain text (shared by the bio writer and the chat).
- `bio.ts` and `actions.ts`: "Write / Tighten my bio" (Phase 1).
- `usage.ts`: the **token budget**. Each API response is logged in `AiUsage`. Budget tokens = uncached input + cache writes + output + cache reads × 0.1, per band per calendar month (UTC). The chat and the bio writer refuse once it's used up.
- `tools/`: the **tool registry**. Each tool has a name, a kind (`read` runs at once, `ui` only shows something, `write` waits for the user's confirmation), a zod input schema (sent as JSON Schema and checked again before running), and a handler. Tools never throw; failures come back as error results the model can read.
- `chat/`: the chat engine.
  - `personas.ts`: per persona, the system prompt, the context slices, and the tool names (`band_manager`, `direct_promo`, `social_promo`).
  - `context.ts`: loads and renders the band context (profile, media counts, catalog summary, manager notes, linkable pages, "coming soon" sections).
  - `history.ts`: pure helpers that turn stored messages into API messages (merging, trimming old turns) and into chat bubbles.
  - `run.ts`: one chat turn, as an async generator of stream events (details in `Features/3 - Band Manager (AI Chat, Tools, Manager Notes).md`).
  - `queries.ts`, `actions.ts`, `managerPage.ts`: thread list, thread view, delete, and the page loader.
- Streaming goes through a route handler (`src/app/api/ai/chat/route.ts`), not a server action, as newline-delimited JSON. The client (`src/components/chat/useChatStream.ts`) reads it with `fetch` and refreshes the page when the turn ends.
- **Caching:** the static persona prompt has its own cache breakpoint, and the conversation tail uses automatic caching (top-level `cache_control`).
- **Thinking blocks are not stored.** The band context in the system prompt changes between turns, which would invalidate replayed thinking blocks, so stored history keeps only text, tool calls, and tool results.
- Phase 3 added the `catalog` context slice and three read tools (`list_catalog`, `get_track_stats`, `compare_tracks`, in `tools/music.ts`).
- Phase 4 added the `finance` context slice (12-month totals, biggest costs, saved scenarios, category ids) and `tools/finance.ts`: `get_financial_summary` and `run_projection` (read) and `add_transaction` (write, confirmation card).
- Phase 5 added the `gigs` context slice (upcoming gigs, pipeline counts, recent turnout, gigs needing an update) and `tools/gigs.ts`: `get_gigs`, `get_gig_performance`, and `draft_booking_pitch` (read) and `create_gig` (write, confirmation card). `add_transaction` can link to a gig. The booking-pitch writer (`src/server/gigs/pitch.ts`, task `pitch`) is a one-shot Claude call like the bio writer.
- Phase 6 added the `outreach` context slice, `tools/outreach.ts` (four read tools and four write tools; none sends email), the outreach email writer (`src/server/outreach/pitch.ts`, task `outreach`), and a second persona, `direct_promo` (the Direct Promotion guide), served by the same chat route and shown in a reusable side panel (`components/chat/GuidePanel.tsx`).
- Phase 7 added the `social` context slice (also given to the Band Manager, with `get_social_stats`), `tools/social.ts` (`get_social_posts`, `get_social_stats`, `get_post_facts` read; `save_social_posts` write, which only saves drafts), the batch post writer (`src/server/social/generate.ts`, task `social`, structured output), and the third persona, `social_promo` (the Social Media guide), in the same side panel.
- `/manager?prompt=...` pre-fills the message box of a new chat (used by Projections → "Ask the Band Manager"). The user still sends it.

### 4.4 File Storage (`src/server/storage`) ✅
- A `StorageDriver` interface: `createUploadTarget`, `getDownloadUrl`, `head`, `delete`, and `openRead` (a server-side stream, added in Phase 7 for uploading videos to YouTube/TikTok and serving signed media links to platforms). `getStorage()` picks the driver from `STORAGE_DRIVER`.
- **`r2`:** private bucket, presigned PUT and GET URLs.
- **`local`:** development only. Files go in `.data/uploads` and are served by `/api/storage/local` with HMAC-signed URLs.
- **Uploads go browser → storage directly** (start action → signed PUT → finish action that checks the size), so large audio and video files never hit server-function body limits.
- Details: `Features/2 - Band Profile (Details, Lineup, Media, EPK, AI Bio).md` §3.

### 4.5 Integrations (`src/server/integrations`) ✅ (Spotify)
- **Spotify** (`spotify/`): a small Web API client (Client Credentials app token, retries on 429/5xx with `Retry-After`), a catalog sync, and server actions (search, link, sync now, unlink). The band's link is a `PlatformConnection` row (no user tokens: Spotify data here is public catalog data).
- Spotify's February 2026 Development Mode changes removed artist followers/popularity and track/album popularity, the batch endpoints, and capped search at 10 results. The sync therefore imports the catalog (releases, tracks, artwork, UPCs, ISRCs through single-track lookups) and stores followers/popularity only if Spotify sends them. Stream counts come from CSV imports.
- **CSV imports** live with the music domain (`src/server/music/import.ts`, pure parsing in `src/lib/music/`), not here.
- Details: `Features/4 - Music Manager (Catalog, Stats, CSV Import, Spotify).md`.

### 4.5a Social platforms (`src/server/social`) ✅
- **Connectors** (`platforms/`): Instagram (Instagram Login, `graph.instagram.com`), Facebook Pages (Graph API v26.0), YouTube (Data API v3, resumable upload), TikTok (Login Kit + Content Posting API). One `SocialConnector` interface: `isConfigured`, `authorizeUrl`, `connect` (code → tokens + account, or a choice of Facebook Pages), `refresh`, `account` (name, URL, followers), `publish` (done / pending with resumable state / error with retry safety), `metrics`, `revoke`. Shared HTTP helper with timeouts and error kinds (`http.ts`).
- **OAuth** (`oauth.ts`, `/api/social/connect` and `/callback`): an encrypted state cookie ties the sign-in to the band, user, and platform.
- **Tokens encrypted at rest** (`src/server/crypto/tokens.ts`, AES-256-GCM, `TOKEN_ENCRYPTION_KEY`). `connections.ts` decrypts, refreshes near expiry, flags "needs reconnect" on auth errors, and runs the sync (followers → `PlatformStatSnapshot`, post numbers → `SocialPostMetric`).
- **Publishing** (`publish.ts`): a claim with a lease and attempt count, then one connector step; retries only when nothing can have been posted. Media reach platforms through encrypted, 6-hour links served by `/api/social/media/...` (needs a public https `APP_PUBLIC_URL`) or as streams from storage.
- Details: `Features/8 - Social Media Promotion (Posts, Generator, Calendar, Publishing, Analytics, Guide).md`.

### 4.6 Jobs (`src/server/jobs`) ✅ (Spotify sync, scheduled outreach emails, social publishing and sync)
- `client.ts` (the Inngest client) and `functions.ts`, served by `src/app/api/inngest/route.ts`.
- `spotify-daily-sync` (cron, 06:00 UTC) sends one `music/spotify.sync-band` event per linked band; `spotify-sync-band` runs each sync with a concurrency limit.
- `outreach-scheduled-sends` (cron, every 10 minutes) sends one `outreach/message.send` event per due scheduled email; `outreach-send-message` sends it (concurrency 5, 2 retries). Sending claims the message first (status `sending`) so a retry or a second run can't send it twice, and Resend gets an idempotency key per message.
- Locally, run the Inngest dev server on port 18020 and set `INNGEST_DEV` (see `.env.example`). Without it (and without `INNGEST_SIGNING_KEY`), `/api/inngest` answers 500 and logs why; nothing else in the app depends on it.
- `social-scheduled-posts` (cron, every 5 minutes) sends one `social/post.publish` event per due post (scheduled and due, or publishing with an expired lease); `social-publish-post` runs one publishing step (concurrency 5, no Inngest retries: the step retries safely itself). `social-daily-sync` (07:00 UTC) sends `social/sync-band` per band with a working connection; `social-sync-band` syncs followers and post numbers (concurrency 3, 1 retry).
- `notify-daily-digest` (cron, 08:00 UTC, Phase 8) sends `follow_ups_due` and tomorrow's `gig_reminder` notifications; `social-publish-post` gained a `notify` step (`post_failed` / `post_published`).

### 4.6b Settings and notifications (`src/server/settings`, `src/server/notify`) ✅ (Phase 8)
- **Settings actions:**
  - account name, tour flag, and account deletion
  - band rename; member roles, removal, and leaving (a band always keeps an owner)
  - band deletion: media files are removed from storage first, then the database rows cascade
  - invites: SHA-256-hashed one-time tokens, `/invite/<token>`
  - AI voice and allowance; notification choices; push devices
- **The AI writing voice** (`Band.aiTone`/`aiVoiceNotes`) goes into `buildBandContext`, so every AI writer and persona follows it. `getBudgetStatus` uses the band's own allowance (`effectiveBudget`).
- **`notifyBand()`** sends push (`web-push`, VAPID) and email (Resend, `NOTIFY_FROM_EMAIL`). It follows `Membership.notify` over the defaults in `config/settings.ts`, and claims a `NotificationLog` row first, so nothing notifies twice. It never throws.
- **Sign-in** honors a `next` path (`safeNextPath`), so invite links survive sign-in.

### 4.6c Installable app (PWA) ✅ (Phase 8)
- **`src/app/manifest.ts`** builds the manifest from `config/pwa.ts`. Icons are drawn per request with `next/og`.
- **`/sw.js`** is a route rendering the worker from config:
  - It precaches the offline page.
  - Pages load from the network first, with the offline page as a fallback; build files and icons load from the cache first.
  - `/api/` is bypassed.
  - It handles push and notification clicks (same site only).
- **Registration:** `ServiceWorkerRegistrar` registers it in production builds only.
- Details: `Features/9 - Settings, Installable App & Polish (Account, Members, Invites, AI, Notifications, Data, PWA, Tour).md`.

### 4.6a Outreach email (`src/server/outreach/email.ts`, `send.ts`) ✅
- Resend's REST API, with a From name per band on one verified address (`OUTREACH_FROM_EMAIL`), Reply-To and BCC to the band's profile contact email, a 15-second timeout, and an `Idempotency-Key`. A daily cap per band (50). Sending is off when the address or key is missing; the app then offers "open in your email app" and "mark as sent".
- Gmail (OAuth) sending is on the Future list.
- Details: `Features/7 - Direct Promotion (Contacts, Campaigns, AI Pitches, Sending, Guide).md`.

### 4.7 Data Model
The canonical source is `prisma/schema.prisma`.
- **Phase 0:** the Auth.js models, `Band`, `Membership`, and `BandProfile`.
- **Phase 1:** extends `BandProfile` (tagline, contact email, EPK flag) and adds `BandMember` (the lineup) and `MediaAsset` (media library metadata).
- **Phase 2:** adds `ChatThread` (per band and chat section), `ChatMessage` (Anthropic content blocks as JSON), `ManagerNote` (the Band Manager's memory), and `AiUsage` (tokens per request, for the budget).
- **Phase 3:** adds `Release` (artwork from the media library or a Spotify image URL), `Track` (release optional), `TrackStatSnapshot` (per track, platform, day or month, and source; unique on all four plus track), `StatImport` (one CSV upload, for undo), `PlatformConnection` (the Spotify link), and `PlatformStatSnapshot` (artist-level followers/popularity per day).
- **Phase 4:** adds `Transaction` (expense or revenue; amount + currency, the exchange rate used, and `baseAmount` in the base currency; optional release; source manual/import/ai; `externalKey` so re-imported report entries replace themselves) and `Projection` (a saved scenario: name + assumptions JSON). `StatImport` gains `transactionsImported`, and Undo removes an import's ledger entries too.
- **Phase 5:** adds `Venue`, `Contact` (all outreach types, shared with Phase 6; optional venue), and `Gig` (day, status, billing, optional venue and booking contact, venue-local "HH:MM" times, deal type/fee/percent/ticket price/currency, capacity override, tickets sold, notes), with enums `ContactType`, `GigStatus`, `GigBilling`, `GigDealType`. `Transaction` gains `gigId` (SetNull), so gig money lives in the ledger. Migration: `npm run db:migrate -- --name gigs`.
- **Phase 6:** `Contact` gains `genres[]`, `location`, `optedOut` (do not contact), and an index on `[bandId, email]`. Adds `Campaign` (goal release/gig/general, optional release or gig, brief, dates, archived), `OutreachThread` (one contact in one campaign: stage, follow-up date, last sent, notes; unique per campaign and contact), and `OutreachMessage` (pitch, follow-up, or logged reply; status draft/scheduled/sending/sent/failed/canceled; scheduled time, sent time and via, provider id, error, AI-drafted), with enums `CampaignGoal`, `OutreachStage`, `OutreachMessageKind`, `OutreachMessageStatus`, `OutreachSentVia`. Migration: `npm run db:migrate -- --name direct_promotion`.
- **Phase 7:** adds `SocialPost` (one per platform: status draft/approved/scheduled/publishing/posted/failed, title, body, ordered `mediaIds[]`, media idea, goal, tone, `batchId`, optional release or gig, `scheduledFor`, resumable `publishState`, lease `lockedUntil`, `attempts`, error, posted time and via, external id/URL, AI-drafted) and `SocialPostMetric` (per post per day: views, likes, comments, shares, saves; api or manual), with enums `SocialPostStatus`, `SocialPostVia`, `SocialMetricSource`. `PlatformConnection` gains encrypted `accessToken`/`refreshToken`, `tokenExpiresAt`, `scopes[]`, `needsReconnect`, `connectedById`; `PlatformStatSnapshot` gains `manual`. Migration: `npm run db:migrate -- --name social_promotion`.
- **Phase 8:**
  - `Band` gains `aiTone`, `aiVoiceNotes`, and `aiMonthlyBudget`.
  - `Membership` gains `notify` (JSON), and `User` gains `tourSeenAt`.
  - Adds `BandInvite` (token hash, role, optional email, expiry, accepted/revoked, inviter and acceptor), `PushSubscription` (endpoint, keys, device label), and `NotificationLog` (unique per user, event, and key).
  - Migration: `npm run db:migrate -- --name settings_pwa`.

The full target is in Plan §5.

## 5. Local Development

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then fill in DATABASE_URL, AUTH_SECRET, AUTH_DEV_LOGIN=true, STORAGE_DRIVER=local
                            # (+ ANTHROPIC_API_KEY, or run `ant auth login`, for the AI features)
npm run db:push             # create tables (or: npm run db:migrate -- --name init, to start migration history)
npm run db:seed             # dev user + Night Delay
npm run dev                 # http://localhost:18000
```

- Ports: the dev server uses **18000**, Prisma Studio uses **18005** (`npm run db:studio`), and the Inngest dev server uses **18020**. Other test servers use 18001–18099.
- Local Postgres options:
  - **Neon dev branch** (simplest; matches production)
  - **Docker**, with Docker Desktop running: `docker run -d --name bms-pg -e POSTGRES_USER=bms -e POSTGRES_PASSWORD=bms -e POSTGRES_DB=bms -p 18010:5432 postgres:17-alpine`, then `DATABASE_URL=postgresql://bms:bms@localhost:18010/bms`
  - `prisma dev` is **not** suitable, because it ignores port flags and binds outside 18000–18099.
- Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- Every localhost process is stopped after testing.

## 6. Environment Variables
See `.env.example`. Current: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`, `AUTH_RESEND_KEY`, `AUTH_DEV_LOGIN` (Phase 0); `ANTHROPIC_API_KEY`, `STORAGE_DRIVER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (Phase 1). Phase 2 added none. Phase 3: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `INNGEST_DEV` (local), `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` (production). Phase 4 added none (exchange rates come from Frankfurter, which needs no key; only currency codes and a date are sent). Phase 5 added none. Phase 6: `OUTREACH_FROM_EMAIL` (the sending address, on a domain verified in Resend) and `OUTREACH_RESEND_KEY` (optional; falls back to `AUTH_RESEND_KEY`). Without them, sending from the app is off and the rest of Direct Promotion still works. Phase 7 (all optional): `TOKEN_ENCRYPTION_KEY`, `APP_PUBLIC_URL`, `META_APP_ID`/`META_APP_SECRET`, `INSTAGRAM_APP_ID`/`INSTAGRAM_APP_SECRET`, `YOUTUBE_CLIENT_ID`/`YOUTUBE_CLIENT_SECRET` (fall back to `AUTH_GOOGLE_*`), `TIKTOK_CLIENT_KEY`/`TIKTOK_CLIENT_SECRET`. Without them, bands plan posts and post them by hand. Phase 8 (all optional): `NOTIFY_FROM_EMAIL` (invites and email notifications; falls back to `OUTREACH_FROM_EMAIL`) and `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT` (web push).
Phase 9 will add error monitoring (e.g. `SENTRY_DSN`).

`next.config.ts` raises the server-action body limit to 4.4 MB for the CSV import (the browser sends only the columns in use; Vercel caps request bodies at 4.5 MB).
