# 1 - App Foundation (Shell, Theme, Sign-in, Bands)

**Phase:** 0 · **Status:** Built (2026-12-08). Database-backed flows still need a live test, see "Verification" below.

## What it is

The frame every other feature lives in:

- **App shell.** Left sidebar on desktop, bottom tab bar on phones, and a top bar with the band switcher and account menu.
- **Theme.** Light, dark, and system modes, styled after the Night Delay logo.
- **Sign-in.** Google, email magic link, or a local-only developer login.
- **Bands.** One account can belong to many bands. Users create their first band during onboarding and can switch between bands at any time.

## How it works for users

1. **Sign in** at `/signin`. Only the methods configured in `.env` appear. Visiting any app page while signed out redirects here.
2. **Onboarding** (`/onboarding`). A user with no band is sent here to create one: name (required), plus "based in" and genres (optional). They become the band's **owner**, and it becomes their active band.
3. **The app.** Every section appears in the sidebar. Sections that aren't built yet show a "Coming in Phase N" placeholder with the section's description.
4. **Band switcher** (top bar). Lists the user's bands with their role, and switches the active band. Everything in the app is scoped to the active band. "Create a band" goes back to onboarding (`/onboarding?new=1`), with a Cancel button.
5. **Account menu** (avatar, top right). Shows name and email, a theme picker (Dark / Light / System), and Sign out.
6. **Sidebar collapse.** A button at the bottom of the sidebar switches to an icon-only rail. The choice is remembered.

### Mobile
- Bottom tab bar: **Manager, Music, Gigs, Social**, and **More**. More opens a bottom sheet with Band Profile, Direct Promotion, Costs & Revenue, and Settings.
- The active tab shows three purple dots above its icon, like the dots over the "i" in the Night Delay logo.
- Safe-area insets are respected, so content clears the iPhone home indicator.

## Design system

| Element | Details |
|---------|---------|
| Colors | Near-black `#0A0A0A` and cream `#EFEBE1` (from the logo), purple primary accent, green secondary accent. Every value is in `config/theme.ts`. |
| Light mode | Cream background, black text, deeper purple and green for contrast. |
| Shapes | Pill buttons and nav items with 1.5px outlines (`border-brand` utility). Cards are outlined, with no shadows. |
| Type | Figtree (self-hosted). Headings are semibold italic, echoing the slanted wordmark. |
| Motif | Three dots: `ThreeDotLoader` (pulsing loading and AI-thinking indicator) and `NavDots` (static active-item marker). |
| Wordmark | "BandManager**Suite**" in a pill outline, with "Suite" in purple. Shows a "BMS" monogram when the sidebar is collapsed. |
| Credit | "Made by **Night Delay**" in the sidebar footer and on sign-in and onboarding pages. It links out once `NIGHT_DELAY_URL` is set. |

## Technical description

### Config files
| File | Holds |
|------|-------|
| `config/theme.ts` | Color tokens (dark/light), shape tokens, theme cookie, default theme, media queries |
| `config/fonts.ts` | next/font setup. It lives in config because next/font only accepts literal options. |
| `config/ui_config.ts` | Layout sizes, loader timing, icon sizes, form limits, sidebar cookie |
| `config/navigation.ts` | Sections: label, route, icon, sidebar group, mobile placement, description, planned phase. `DEFAULT_ROUTE`. |
| `config/copy.ts` | All user-facing UI text |
| `config/auth.ts` | Auth routes, provider ids, email "from" address |
| `config/site_metadata.ts` | Title, description, wordmark, credit text |
| `config/external_links.ts` | `NIGHT_DELAY_URL` |
| `config/demo_data.ts` | Seed data: dev user and Night Delay (name only; no invented profile details) |

**Enforcement.** `eslint.config.mjs` fails lint for hex/rgb colors, `http(s)://` URLs, or raw JSX text in `src/app` and `src/components`.

### Theming pipeline
1. `src/lib/theme/css.ts` converts each config token into a `--bms-*` CSS variable. The root layout renders one `<style>` with:
   - `:root` (dark)
   - `[data-theme="light"]`
   - `@media (prefers-color-scheme: light) [data-theme="system"]`
2. `src/app/globals.css` (`@theme inline`) maps the variables onto Tailwind names: `bg-canvas`, `bg-surface`, `text-fg-muted`, `border-line`, `bg-purple`, `text-on-purple`, `rounded-card`, and so on.
3. The root layout reads the `bms-theme` cookie and sets `<html data-theme>` on the server, so there's no flash on load.
4. The account menu sets the attribute right away. Then `setThemePreferenceAction` saves the cookie and `User.themePreference`.
5. A unit test checks that every color key in config has a Tailwind mapping, and that dark and light have the same keys.

### Auth (`src/auth.ts`, Auth.js v5 beta)
- Prisma adapter with JWT sessions. JWT is required by the Credentials provider and avoids a database lookup on every request.
- Providers are added only when their env vars exist:
  - Google: `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`
  - Resend magic link: `AUTH_RESEND_KEY`
  - Dev login: `AUTH_DEV_LOGIN=true`, and the build is not production
- `src/server/auth/session.ts`:
  - `getCurrentUser()` loads the user from the database. If the token points to a user that no longer exists, it returns null, so there are no redirect loops.
  - `requireUser()` returns the user or redirects to sign-in.
  - `getBandContext()` returns the user, their memberships, and the active band. It redirects to onboarding if the user has no bands, and repairs a stale `activeBandId`.
- `src/server/auth/access.ts`: `requireBandAccess(userId, bandId, minRole)` is the guard for all band-scoped data. Roles rank `owner > member > viewer`.
- No `proxy.ts` (Next 16's renamed middleware). Route protection happens in `src/app/(app)/layout.tsx`, on the server.

### Data (Prisma 7, `prisma/schema.prisma`)
- Auth.js models: `User` (plus `themePreference` and `activeBandId`), `Account`, `Session`, `VerificationToken`.
- `Band` (with a unique `slug`), `Membership` (unique on `userId` + `bandId`, with a role), and `BandProfile` (core fields; Phase 1 extends it).
- The client is generated to `src/generated/prisma` (gitignored; regenerated on `npm install`). It connects through `@prisma/adapter-pg`, and the URL is read in `prisma.config.ts`.
- Creating a band runs in a transaction that creates the band, the owner membership, and the profile, then sets the active band. Slug collisions get numbered suffixes (`night-delay-2`), and the insert is retried on a race.

### Routes
| Route | File | Notes |
|-------|------|-------|
| `/` | `src/app/page.tsx` | Redirects to `DEFAULT_ROUTE` (`/manager`) |
| `/signin`, `/signin/check-email` | `src/app/signin/` | Outside the shell |
| `/onboarding` | `src/app/onboarding/page.tsx` | Outside the shell; `?new=1` adds another band |
| Sections | `src/app/(app)/<section>/page.tsx` | Placeholders built from navigation config |
| `/api/auth/*` | `src/app/api/auth/[...nextauth]/route.ts` | Auth.js handlers |

### Components
- `ui/`: `Button` (with `buttonClasses()` for links), `Card`, `TextField`, `EmptyState`, `ThreeDotLoader`, `NavDots`
- `brand/`: `Wordmark`, `MadeByCredit`, `CenteredFrame`
- `shell/`: `AppShell`, `Sidebar`, `MobileTabBar`, `BandSwitcher`, `UserMenu` (all Radix-based where interactive)
- `sections/`: `PageHeader`, `SectionPlaceholder`
- `onboarding/`: `CreateBandForm` (`useActionState`)

### Verification (2026-12-08)
- ✅ `tsc`, `eslint` (including a check that the config-paradigm rules fire), 24 unit tests, and `next build` all pass.
- ✅ Dev server smoke test on :18000:
  - `/` redirects to `/manager`, which redirects to `/signin` when signed out
  - The sign-in page renders, including the dev login
  - The theme cookie switches `data-theme`
  - Unknown routes return 404
- ⏳ **Not yet tested live:** sign-in, onboarding, band switching, and theme saving, because these need a running Postgres and no local database could be started in this session. See the run steps in `App Software Architecture.md` §5.
