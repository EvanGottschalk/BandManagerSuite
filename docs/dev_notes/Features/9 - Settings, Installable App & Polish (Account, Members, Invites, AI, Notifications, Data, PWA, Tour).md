# 9 - Settings, Installable App & Polish (Account, Members, Invites, AI, Notifications, Data, PWA, Tour)

**Phase:** 8 · **Built:** 2026-12-14 · **Plan:** `Plans/1 - Initial Development Plan.md` §8 Phase 8

Everything around the sections:
- **Settings**: your account, the band's members and invites, the theme, connected platforms, the AI's writing voice and monthly allowance, notifications, and data export.
- **Installable app (PWA)**: a manifest, generated icons, a service worker with an offline page, and web push notifications.
- **Polish**: a welcome tour with a getting-started checklist, loading and error states inside the app frame, a skip link, and reduced motion.

---

## 1. What the user sees

Settings lives at `/settings`. Each tab is its own page (`SETTINGS_TABS` in `config/settings.ts`).

| Tab | Route | What it does |
|---|---|---|
| Account | `/settings` | Edit your name. See your email (read-only), how you sign in, and your bands with your role in each. **Show the tour again.** Sign out. **Delete your account** (type `DELETE`). |
| Band & members | `/settings/band` | **Rename the band** (owners). **Members**: change roles and remove people (owners), or leave the band. **Invite people** (owners): optional email plus a role, giving a one-time link that is shown once, has a copy button, and is emailed if email is set up. Open invites can be revoked. **Delete the band** (owners, type the band's name). |
| Appearance & app | `/settings/appearance` | Theme cards (Dark, Light, System), the same setting as the account menu. **Install the app**: a native Install button where the browser offers one, Add to Home Screen steps on iOS, the browser menu elsewhere, and "Installed" once it is. |
| Connections | `/settings/connections` | Spotify, Instagram, Facebook, TikTok, YouTube, and email sending, each with status, account, and last sync. **Sync now** and **Disconnect** for social accounts; **Manage/Connect** links go to the section that owns each one. |
| AI | `/settings/ai` | **Writing voice**: a tone (or none) plus style notes, used in every AI prompt. **Monthly allowance**: a meter; owners can lower it or reset to the default. **Usage**: this month by feature and by person, plus a six-month table. |
| Notifications | `/settings/notifications` | **This device**: turn push on or off, send a test, and see and forget devices. **What to tell you about**: a table of events × Push / Email for the active band. |
| Data | `/settings/data` | Download **Everything (JSON)**, or CSVs of costs & revenue, contacts, gigs, tracks, and social posts (members and owners). |

Other screens:
- **`/invite/<token>`** (outside the app frame):
  - It shows who invited you, the band, and the role.
  - Signed out, it shows **Sign in to join**, which opens the sign-in page with `?next=` and comes back afterwards.
  - Signed in, it shows **Join <band>**. Joining makes that the active band and opens the app.
  - Someone already in the band gets **Open the band** instead.
  - An expired, used, revoked, or unknown link gets a clear message.
- **Welcome tour** (a modal) shows after sign-in until it's finished or skipped. It has a welcome step, one step per section (each with an "Open …" link), and a **Getting started** checklist built from real data: complete profile, a release, a gig, a connection, a bandmate or invite, and a chat.
- **Account menu**: **Install app** appears when the browser offers it.
- **`/offline`**: shown by the service worker when a page can't load, with **Try again**.

## 2. Roles (`MEMBERSHIP_ROLES`)

| Role | Can |
|---|---|
| Owner | Everything, plus members, invites, renaming, the AI allowance, and deleting the band |
| Member | Add and change everything in the sections, set the writing voice, export data |
| Viewer | Look at everything; change only their own notification settings |

Rules (pure functions in `src/lib/settings.ts`; the actions enforce them):
- **A band always has an owner** (`keepsAnOwner`). You can't demote, remove, or let leave the last owner.
- Owners remove other people; everyone removes themselves with **Leave band**. The only member can't leave, and must delete the band instead.
- **Deleting an account** (`accountDeletionPlan`):
  - Bands where you're the only member are deleted with it.
  - Being the only owner of a band that has other members blocks it until you make someone else owner.

## 3. Invites (`src/server/settings/invites.ts`)

- **The token:** a 32-byte random token, base64url, in the link `<APP_PUBLIC_URL or SITE_URL>/invite/<token>`. Only its **SHA-256 hash** is stored (`BandInvite.tokenHash`), so the link is shown once.
- **Limits:**
  - Single use, with a transaction that claims `acceptedAt`.
  - Expires after `INVITE_LIMITS.expiresDays` (7).
  - At most `maxPending` (20) open invites per band.
- **The email is informational.** Anyone with the link can use it. This keeps it working when someone signs in with a different address.
- **Someone already in the band** keeps their role: an invite never demotes anyone. Their invite stays open.
- **When someone joins,** owners get the `member_joined` notification.
- **Sign-in `next`:**
  - The sign-in forms carry a hidden `next` field.
  - `safeNextPath` accepts only paths on this site: no `//host`, absolute URLs, backslashes, or control characters.
  - A failed sign-in keeps `next` in the redirect.

## 4. AI preferences

- **Writing voice:**
  - `Band.aiTone` holds a tone id from `AI_TONES`, and `Band.aiVoiceNotes` holds the style notes.
  - `bandVoice()` turns them into one line, which `buildBandContext` adds as "The band's writing voice …" when one is set.
  - This applies to the **bio writer, booking pitches, outreach pitches, the post generator, and every chat persona**.
  - The social generator's own per-batch tone still applies on top of it.
- **Allowance:**
  - `Band.aiMonthlyBudget` (null = `AI_MONTHLY_TOKEN_BUDGET_PER_BAND`).
  - `effectiveBudget()` clamps it between `AI_PREFERENCE_LIMITS.budgetMin` and the config default. Owners can lower it, not raise it above the default.
  - `getBudgetStatus` uses it, so every AI feature respects it.
- **Usage:** grouped from `AiUsage` (by task and by user this month; by month with `date_trunc` for six months). It is weighted like the budget (cache reads at 10%).

## 5. Notifications (`src/server/notify/`)

| Event | Default push / email | Who | Sent when |
|---|---|---|---|
| `post_failed` | on / on | members+ | The scheduler fails to publish a post (after `advancePublish` in the Inngest job) |
| `post_published` | off / off | members+ | The scheduler publishes a post |
| `follow_ups_due` | on / off | members+ | The daily digest (08:00 UTC) finds outreach follow-ups due |
| `gig_reminder` | on / off | everyone | The daily digest finds a confirmed gig tomorrow |
| `budget_low` | off / on | owners | Usage passes `AI_BUDGET_WARNING_RATIO`, once a month |
| `member_joined` | on / off | owners | Someone uses an invite link |

- **`notifyBand()`:**
  - Reads each member's `Membership.notify` JSON over the defaults (`resolveNotify`) and skips roles below the event's `minRole`.
  - **Claims a `NotificationLog` row first** (unique on user + event + key), so a repeated job never notifies twice.
  - Then sends push to every device and email to the account address.
  - It **never throws**.
- **Push:**
  - Uses `web-push` with VAPID keys. Devices are stored in `PushSubscription`, with a "Chrome · Android" style label from the user agent.
  - Devices the push service reports as gone (404/410) are deleted.
- **Email:** sent through Resend from `NOTIFY_FROM_EMAIL`, falling back to `OUTREACH_FROM_EMAIL`. Invites use the same sender.
- **Notifications from "Post now"** (a person pressing the button) aren't sent: they see the result on screen.

## 6. Installable app (PWA)

- **`src/app/manifest.ts`:** standalone display, start at `/manager`, dark canvas colors, and icons at 192/512, plain and maskable.
- **Icons:**
  - They are drawn at request time with `next/og` (`src/lib/pwa/iconMark.tsx`): the monogram in the logo's rounded outline, with the three purple dots.
  - Routes: `/pwa-icon/<size>[-maskable]`, plus `apple-icon` (180).
  - Colors come from `config/theme.ts` through `PWA_ICON_STYLE`.
- **Service worker** (`/sw.js`, a route that renders `src/lib/pwa/serviceWorker.ts` from `config/pwa.ts`):
  - It precaches `/offline`.
  - Pages load from the network first, falling back to the offline page.
  - `/_next/static` and icons are served cache-first.
  - It never touches `/api/` or other origins.
  - It shows push notifications and opens their link on tap (same site only).
  - Old caches are dropped when `SERVICE_WORKER_CACHE` changes.
- **Registration:**
  - `ServiceWorkerRegistrar` in the root layout registers the worker, **in production builds only** (`SERVICE_WORKER_IN_DEVELOPMENT = false`).
  - `src/lib/client/pwa.ts` catches `beforeinstallprompt` early for the Install buttons, and handles subscribing and unsubscribing push.
- **iOS:** `appleWebApp` metadata. Push on iPhone/iPad needs the app installed to the home screen (iOS 16.4+).

## 7. Data export (`src/server/settings/export.ts`, `GET /api/export?bandId=&file=`)

- **Access:** members and owners. The route checks `requireBandAccess(..., 'member')` and responds with `Content-Disposition: attachment` and `no-store`.
- **JSON** (`format: 1`) includes:
  - the band and its profile, lineup, media metadata, and members
  - releases and tracks, track and platform stats, and connections (account names only)
  - transactions, projections, venues, contacts, and gigs
  - campaigns with their threads and messages
  - social posts with metrics, manager notes, and chats
- **Never exported:** OAuth tokens, invite hashes, publish state, and media files.
- **CSV:**
  - CRLF line endings and quoted fields.
  - **Formula-safe:** text starting with `= + - @` gets a leading `'`.

## 8. Polish

- **`(app)/loading.tsx`:** three-dot loader while a section loads; the sidebar stays usable.
- **`(app)/error.tsx`:** errors stay inside the app frame, with **Try again**.
- **Skip to content** link in `AppShell`. `<main id="main-content">` can take focus.
- **Reduced motion:** transitions and smooth scrolling are turned off site-wide.
- **Native radios** for the theme and tone pickers (arrow keys work). The notification table uses row headers and labeled checkboxes.
- **Account menu theme:** keyed by theme, so changing it in Settings updates the menu.
- **Performance pass (light):**
  - Recharts and lucide are already tree-shaken by Next's defaults.
  - Settings pages each load only their own data.
  - The tour's checklist queries run only while the tour is unseen.

## 9. Data (`prisma/schema.prisma`)

| Model or field | Purpose |
|---|---|
| `Band.aiTone`, `aiVoiceNotes`, `aiMonthlyBudget` | AI preferences |
| `Membership.notify` (JSON) | Notification choices per person per band |
| `User.tourSeenAt` | Welcome tour finished or skipped |
| `BandInvite` | Invite links (hash, role, email, expiry, accepted/revoked) |
| `PushSubscription` | Push devices per user |
| `NotificationLog` | Every notification sent (dedupe + audit) |

Migration: `npm run db:migrate -- --name settings_pwa`.

## 10. Code map

- **Config:**
  - `config/settings.ts`: tabs, roles, invites, tones, limits, events, export files, tour
  - `config/pwa.ts`
  - `config/copy.ts`: `SETTINGS_COPY` … `EXPORT_COLUMNS`
  - `JOB_SCHEDULES.notifyDailyDigest`
- **Pure logic:** `src/lib/settings.ts`
- **Server:**
  - `src/server/settings/`: `actions`, `queries`, `invites`, `export`, `bands`
  - `src/server/notify/`: `send`, `events`, `push`, `email`
- **UI:**
  - `src/components/settings/*`
  - `src/components/onboarding/WelcomeTour.tsx`
  - `src/components/pwa/*`
  - `src/app/(app)/settings/*`
  - `src/app/invite/[token]`, `src/app/offline`
- **PWA routes:**
  - `src/app/manifest.ts`, `src/app/sw.js/route.ts`
  - `src/app/pwa-icon/[size]/route.tsx`, `src/app/apple-icon.tsx`
- **Jobs:**
  - The `notify-daily-digest` cron.
  - `social-publish-post` gained a `notify` step.

## 11. Environment (all optional; see `.env.example`)

- `NOTIFY_FROM_EMAIL`: sender for invites and email notifications (falls back to `OUTREACH_FROM_EMAIL`).
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`: web push. Generate with `npx web-push generate-vapid-keys`.

Without them, invites are copied by hand, and Settings → Notifications explains what's missing.

## 12. Known gaps

- **No in-app notification inbox:** only push and email.
- **Untested** against a live database, real push services, or Resend.
- **Account and band deletion:** best-effort removal of media files from storage. Files that fail to delete are logged and left behind.
- **No data import** from the JSON export yet.
- **The light performance pass** made no bundle-size measurements; Playwright and load checks are Phase 9.

## 13. Tests

`tests/settings.test.ts` (19 tests) covers:
- `safeNextPath`, owner rules, invite states, and the deletion plan
- notification defaults, roles, and changes; device labels
- the writing voice in prompts, and budget clamping
- CSV quoting and formula defusing
- the manifest, and that the service worker parses
- Settings links for the AI, and the tour copy

`tests/chat.test.ts` was updated because every section is now built.
