# App Software Architecture

> **Status:** Phase 0 (foundation) and Phase 1 (Band Profile) are built. ✅ marks what exists, and anything unmarked is still the target design from `Plans/1 - Initial Development Plan.md`. Per-feature technical detail lives in `docs/dev_notes/Features/`.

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
│  ├─ src/server/<domain>/*      business logic per section (bands ✅, theme ✅, profile, music, gigs,    │
│  │                             finance, outreach, social)                                              │
│  ├─ src/server/ai/*            Claude client, personas, context builder, tool registry, budgeting      │
│  ├─ src/server/integrations/*  platform connectors (spotify, youtube, meta, tiktok, gmail, csv)        │
│  ├─ src/server/jobs/*          Inngest functions (stat sync, post publishing, follow-ups)              │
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
| @anthropic-ai/sdk | 1.18 | Claude API (Phase 1: bio writer). Model + effort in `config/ai.ts` |
| @aws-sdk/client-s3 + s3-request-presigner | 3.x | Cloudflare R2 through its S3-compatible API |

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
  ai.ts                     Model id, refusal fallback, per-task effort / max tokens ✅
  ai_prompts.ts             Prompt text (bio writer ✅; Phase 2 adds personas and starter prompts)
  integrations.ts           (Phase 3+) Platform endpoints, scopes, sync intervals
  finance.ts                (Phase 4) Transaction categories, projection defaults
  gigs.ts                   (Phase 5) Gig statuses, deal types, billing types
  EXAMPLE - *.ts            Reference files from another project (excluded from TS/lint)
/src
  /app                      Routes (see App UI Architecture.md) ✅
    (app)/                  Signed-in, band-scoped sections, wrapped in AppShell ✅
    epk/[slug]/             Public press kit (no sign-in) ✅
    api/storage/local/      Dev-only file server for the local storage driver ✅
  /components               ui/, brand/, shell/, sections/, onboarding/, profile/, media/ ✅ (no literals, enforced by lint)
  /server                   Server-only code: auth/, bands/, theme/, db/, profile/, members/, media/, storage/, ai/ ✅
  /lib                      Shared pure helpers: theme/css, slug, genres, navigation, metadata, cn, format, media, profile/, client/dom ✅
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

### 4.3 AI Service (`src/server/ai`): minimal ✅ in Phase 1, full in Phase 2
- **Built in Phase 1:**
  - `client.ts`: a lazy Anthropic client plus `aiErrorMessage()`, which maps SDK errors to user text.
  - `context.ts`: `buildBandContext()`, the band profile and lineup as plain text.
  - `bio.ts` and `actions.ts`: the "Write / Tighten my bio" action.
  - Requests use `claude-opus-5-5`, per-task `effort`, and the server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`). Code always checks `stop_reason` before reading the text.
- **Phase 2 target:**
- `client.ts`: streaming, retries. Model IDs come from `config/ai.ts`.
- `personas/*`: each persona has a system prompt, a list of allowed tools, and the context slices it needs.
- `context/*`: slice builders (profile, catalog, stats trends, gigs, finance summary, outreach pipeline, social calendar, manager notes), each with a token cap.
- `tools/*`: typed tool definitions (zod) with handlers that call domain services. Write tools return `pending_confirmation`, so the user confirms before anything changes.
- `budget.ts`: per-band monthly token accounting.

### 4.4 File Storage (`src/server/storage`) ✅
- A `StorageDriver` interface: `createUploadTarget`, `getDownloadUrl`, `head`, `delete`. `getStorage()` picks the driver from `STORAGE_DRIVER`.
- **`r2`:** private bucket, presigned PUT and GET URLs.
- **`local`:** development only. Files go in `.data/uploads` and are served by `/api/storage/local` with HMAC-signed URLs.
- **Uploads go browser → storage directly** (start action → signed PUT → finish action that checks the size), so large audio and video files never hit server-function body limits.
- Details: `Features/2 - Band Profile (Details, Lineup, Media, EPK, AI Bio).md` §3.

### 4.5 Integrations (`src/server/integrations`), Phase 3+
- Every integration shares one interface: `connect()`, `disconnect()`, `sync(since)`, `publish?(post)`, `capabilities`.
- OAuth tokens are encrypted at rest (AES-GCM, key from env). Results are saved as `*StatSnapshot` time series. CSV importers count as integrations.

### 4.6 Jobs (`src/server/jobs`), Phase 3+
- Inngest functions: daily stat sync, publishing scheduled posts, outreach follow-ups, gig reminders, and the monthly AI budget reset.

### 4.7 Data Model
The canonical source is `prisma/schema.prisma`.
- **Phase 0:** the Auth.js models, `Band`, `Membership`, and `BandProfile`.
- **Phase 1:** extends `BandProfile` (tagline, contact email, EPK flag) and adds `BandMember` (the lineup) and `MediaAsset` (media library metadata).

The full target is in Plan §5.

## 5. Local Development

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then fill in DATABASE_URL, AUTH_SECRET, AUTH_DEV_LOGIN=true, STORAGE_DRIVER=local
                            # (+ ANTHROPIC_API_KEY, or run `ant auth login`, for the AI bio buttons)
npm run db:push             # create tables (or: npm run db:migrate -- --name init, to start migration history)
npm run db:seed             # dev user + Night Delay
npm run dev                 # http://localhost:18000
```

- Ports: the dev server uses **18000** and Prisma Studio uses **18005** (`npm run db:studio`). Other test servers use 18001–18099.
- Local Postgres options:
  - **Neon dev branch** (simplest; matches production)
  - **Docker**, with Docker Desktop running: `docker run -d --name bms-pg -e POSTGRES_USER=bms -e POSTGRES_PASSWORD=bms -e POSTGRES_DB=bms -p 18010:5432 postgres:17-alpine`, then `DATABASE_URL=postgresql://bms:bms@localhost:18010/bms`
  - `prisma dev` is **not** suitable, because it ignores port flags and binds outside 18000–18099.
- Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- Every localhost process is stopped after testing.

## 6. Environment Variables
See `.env.example`. Current: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`, `AUTH_RESEND_KEY`, `AUTH_DEV_LOGIN` (Phase 0); `ANTHROPIC_API_KEY`, `STORAGE_DRIVER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (Phase 1).
Later phases add: `TOKEN_ENCRYPTION_KEY`, `SPOTIFY_CLIENT_ID/SECRET`, `GOOGLE_YOUTUBE_*`, `META_APP_ID/SECRET`, `TIKTOK_CLIENT_KEY/SECRET`, `RESEND_API_KEY`, `INNGEST_EVENT_KEY/SIGNING_KEY`.
