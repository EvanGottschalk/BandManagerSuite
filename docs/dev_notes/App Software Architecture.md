# App Software Architecture

> **Status:** Target architecture from `Plans/1 - Initial Development Plan.md`. No application code exists yet. Update this file as each phase lands and mark sections ✅ once implemented.

## 1. High-Level Overview

```
┌────────────────────────────────────── Client (browser / installed PWA) ────────────────────────────────┐
│ Next.js App Router pages + React components  ←  config/*.ts (theme, labels, nav, ui sizing)            │
│ Shared: AppShell (Sidebar/TabBar), ChatPanel, Charts, Tables, Forms                                    │
└───────────────────────────────┬────────────────────────────────────────────────────────────────────────┘
                                │ Server Actions / Route Handlers (streaming for AI)
┌───────────────────────────────▼────────────────────────────────────────────────────────────────────────┐
│ Server (Next.js, Node runtime)                                                                         │
│  ├─ src/server/domain/*        business logic per section (profile, music, gigs, finance, outreach,    │
│  │                             social)                                                                 │
│  ├─ src/server/ai/*            Claude client, personas, context builder, tool registry, budgeting      │
│  ├─ src/server/integrations/*  platform connectors (spotify, youtube, meta, tiktok, x, gmail, csv)     │
│  ├─ src/server/jobs/*          scheduled/background jobs (stat sync, post publishing, follow-ups)      │
│  └─ src/server/db/*            Prisma client                                                           │
└───────┬───────────────────────┬───────────────────────────┬───────────────────────────┬────────────────┘
        │                       │                           │                           │
 Neon PostgreSQL         Cloudflare R2            Anthropic API           Platform APIs + Email
                                                                          (+ Inngest for jobs)
```

## 2. Repository Layout (planned)

```
/config                 All literal values (Config Paradigm). Imported by src via the "@config/*" alias.
  theme.ts              Light/dark color tokens, fonts, radii, border widths
  ui_config.ts          Component sizing/spacing/behavior
  navigation.ts         Sidebar sections: id, label, icon, route, order, mobile placement
  site_metadata.ts      Title, description, OG, PWA manifest values, "Made by Night Delay" credit
  ai_prompts.ts         Persona system prompts, starter prompts, model IDs per task, token budgets
  integrations.ts       Platform endpoints, scopes, sync intervals, feature flags
  finance.ts            Transaction categories, projection defaults (per-stream payouts, etc.)
  gigs.ts               Gig statuses, deal types, billing types, calendar settings
  external_links.ts     Outbound links
/src
  /app                  Routes (see App UI Architecture.md)
  /components           Presentational + shared components (no literals)
  /server               Server-only code (domain, ai, integrations, jobs, db)
  /lib                  Shared client/server utilities, types, zod schemas
/prisma                 schema.prisma + migrations
/public                 Static assets (logo, icons)
/tests                  Vitest unit + Playwright e2e
/docs/dev_notes         Documentation
```

## 3. Key Subsystems

### 3.1 Config & Theming
- `config/theme.ts` exports `light` and `dark` token sets. A build-time or root-layout step converts them into CSS variables (`--color-bg`, `--color-accent-purple`, …). Tailwind's theme maps to those variables.
- Theme preference: stored on the user record, with a `localStorage` mirror to avoid a flash on load.
- A lint check flags hex colors, `http(s)://` URLs, and user-facing string literals in `src/components` and `src/app`.

### 3.2 Auth & Tenancy
- Auth.js sessions. Data is scoped by `bandId`, and every domain query goes through a `requireBandAccess(bandId, role)` guard.
- Roles: `owner`, `member`, `viewer`.

### 3.3 AI Service (`src/server/ai`)
- `client.ts`: Anthropic SDK wrapper (streaming, retries). Model IDs come from `config/ai_prompts.ts`.
- `personas/*`: each persona defines its system prompt, allowed tools, and the context slices it needs.
- `context/*`: slice builders (profile, catalog, stats trends, finance summary, outreach pipeline, social calendar, manager notes) with per-slice token caps.
- `tools/*`: typed tool definitions (zod schemas) and handlers that call domain services. Write tools return a `pending_confirmation` result, and the UI shows Confirm/Cancel.
- `budget.ts`: per-band monthly token accounting and limit enforcement.

### 3.4 Integrations (`src/server/integrations`)
- Common interface: `connect()`, `disconnect()`, `sync(since)`, `publish?(post)`, `capabilities`.
- OAuth tokens are encrypted at rest (AES-GCM, key from env).
- Results are written as `*StatSnapshot` rows (time series). Charts and AI read from snapshots, never from live API calls.
- CSV importers are treated as integrations with column-mapping profiles in config.

### 3.5 Jobs (`src/server/jobs`)
- Daily stat sync per connection, publishing posts at `scheduled_for`, outreach follow-up reminders, gig reminders, and the monthly AI budget reset.
- Runner: **Inngest**. It runs on Vercel serverless with no separate worker or Redis.

### 3.6 Data Model
See `Plans/1 - Initial Development Plan.md` §5. The canonical source will be `prisma/schema.prisma` once created.

## 4. Environment Variables (planned)
Added to `.env.example` as each phase needs them: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID/SECRET`, `ANTHROPIC_API_KEY`, `R2_*`, `TOKEN_ENCRYPTION_KEY`, `SPOTIFY_CLIENT_ID/SECRET`, `GOOGLE_YOUTUBE_*`, `META_APP_ID/SECRET`, `TIKTOK_CLIENT_KEY/SECRET`, `RESEND_API_KEY`, `INNGEST_EVENT_KEY/SIGNING_KEY`.

## 5. Local Development
- Dev server on **localhost:18000**. Playwright and other test servers use 18001–18099.
- Every localhost process is stopped after testing.
