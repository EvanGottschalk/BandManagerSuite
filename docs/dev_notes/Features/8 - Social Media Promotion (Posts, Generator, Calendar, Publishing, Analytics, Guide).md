# 8 - Social Media Promotion (Posts, Generator, Calendar, Publishing, Analytics, Guide)

**Phase:** 7 · **Built:** 2026-12-14 · **Plan:** `Plans/1 - Initial Development Plan.md` §8 Phase 7

The band's social media in one place: Claude writes a batch of posts for Instagram, Facebook, TikTok, and YouTube around a goal (a release, a show, behind the scenes), with fitting photos and videos from the media library. The band reviews and approves them, plans them on a calendar, and either lets the app publish them (connected accounts) or posts them by hand. Followers and post numbers sync daily, or are entered by hand, and feed the analytics. A guide chat beside the page plans posts and reads the numbers.

**Principle:** the AI never publishes or schedules. It writes drafts; only a person approves, schedules, or presses Post now.

---

## 1. What the user sees

Route `/promotion/social`, with five tabs (`SOCIAL_TABS` in `config/social.ts`). The layout (`src/app/(app)/promotion/social/layout.tsx`) adds the header, the **guide panel**, and alerts above the tabs: posts that didn't publish (links to the Failed view) and accounts that need reconnecting (links to Connections).

| Tab | Route | What it does |
|-----|-------|--------------|
| Posts | `/promotion/social?view=&platform=&batch=&more=` | Views **Upcoming** (approved/scheduled/publishing, by time), **Needs review** (drafts), **Posted**, **Failed**, each with a count. Opens on Needs review when drafts are waiting. Platform filter. Each row: thumbnail, platform, status chip, time (planned / publishes / posted; "Due: post it now" for planned posts whose time has come), first line and caption, file count, checks that fail, numbers for posted posts, and **Approve** on drafts that pass the checks. `?batch=<id>` shows one generated batch with **Approve all** (skips posts that fail checks). 50 per page, **Show more**. |
| Calendar | `/promotion/social/calendar?view=month\|week&date=YYYY-MM-DD` | Month or week grid of posts in the viewer's time zone (rendered after hydration), each a chip with the platform dot, local time, and first line; drafts dashed, failed in red. Gigs and releases show as reference chips. **Drag a post to another day** to move it (keeps its time; optimistic, undone on error). Phones get an agenda list (no dragging; change the time on the post). |
| Create | `/promotion/social/create?goal=&release=&gig=` | The batch generator (§4) and **Blank post** for a chosen platform. `?goal=gig_promo&gig=<id>` / `?goal=release_hype&release=<id>` pre-fill it (from gig and release pages). |
| Analytics | `/promotion/social/analytics?range=30\|90\|365` | §7. **Update followers** (manual counts). |
| Connections | `/promotion/social/connections?connected=&error=&pick=facebook` | A card per platform: what it publishes, the connected account (link, followers, last sync and its error), **Connect** / **Reconnect** / **Sync now** / **Disconnect** (two-step). Platforms whose keys aren't set say so. After Facebook sign-in with several Pages, a dialog picks the Page. |

**Post page** (`/promotion/social/posts/[postId]`):
- Platform badge, status chip, "Drafted by AI".
- **Platform** (switchable except while scheduled), **Title** (YouTube always; TikTok photo posts), **Caption** with character and hashtag counters against the platform's limits.
- **Photos and videos**: thumbnails in order with move earlier/later and remove; **Add media** opens the picker (library photos, logos, and videos, several at once, or upload). Deleted library files are reported. The AI's **Idea for media** (what to shoot) shows when it had nothing fitting.
- **About**: a release or gig.
- **Checks**: the post's format (text, photo, carousel, video) and what the platform won't accept (§3).
- **Save**, **Approve** (drafts). Saving an approved or scheduled post that now fails checks sends it back to Needs review; a scheduled post whose platform got disconnected becomes a planned (manual) post. Both are explained in a notice.
- **Copy to another platform** (a new draft with the same caption and media; opens it), **Delete** (two-step; never removes a published post from the platform).
- **Publish** panel:
  - Connected platform: a date-time field, **Schedule** (the app publishes it then), **Post now**; scheduled posts show the time and **Don't publish automatically**.
  - Not connected: **Plan for** (a reminder on the calendar), **Clear the time**, and a link to connect it.
  - Publishing: "On its way" and **Check again**. Failed: the reason and **Try again**.
  - Notices when the app can't publish it itself (TikTok videos over 64 MB) or when the app isn't on a public https address (platforms must download the files).
  - Unsaved edits are saved before any publish action.
- **Post it yourself**: **Copy caption** (title + caption), the platform's site, a download link per file, an optional link to the live post, and **Mark as posted**.
- **Posted** posts: when and how (by the app or by hand), a link to the post, and **Numbers**: history (date, views, engagement), the latest breakdown, and **Log numbers** (views, likes, comments, shares, saves; today's totals).

**Elsewhere:** gig pages (upcoming, not cancelled) and release pages have **Promote on social**, which opens Create pre-filled. The gig page keeps "Plan promotion with the Band Manager".

**Roles:** viewers see everything and can read the guide's chats; members and owners can change anything, including connecting accounts.

## 2. Statuses (`config/social.ts` `SOCIAL_POST_STATUSES`)

| Status | Meaning | `scheduledFor` means |
|--------|---------|----------------------|
| draft (Needs review) | Written, not approved | A planned time (optional) |
| approved | Ready; schedule it or post it by hand | A planned time for posting by hand (optional) |
| scheduled | The app publishes it at the time | The publish time |
| publishing | Being published (or the platform is processing it) | — |
| posted | Live (by the app or marked by hand) | — (`postedAt`) |
| failed | Didn't publish; the reason is shown | — |

Draft, approved, scheduled, and failed posts can be edited. Editing a failed post resets it to approved.

## 3. Platform rules (`SOCIAL_PLATFORMS`, `src/lib/social/posts.ts`)

| | Formats | Caption | Hashtags | Title | Files |
|---|---|---|---|---|---|
| Instagram | photo, carousel (photos and videos), video (Reels) | 2,200 | 30 | — | 10 |
| Facebook Page | text, photo, video | 5,000 | 5 (advice) | — | 1 |
| TikTok | video, photo, carousel (photos only) | 2,200 | 8 (advice) | photo posts, 90 | 10 |
| YouTube | video | 5,000 | 15 | required, 100 | 1 |

`checkPost` returns problems: empty, needsMedia, format, mediaType, tooManyFiles, carouselVideo, captionTooLong, tooManyHashtags, titleRequired, titleTooLong. Posts with problems can't be approved, scheduled, or published. `publishProblems` adds limits for app publishing only (TikTok one-piece upload ≤ 64 MB). Each platform also has a `bestHour` (planned times), a fixed chart color slot, and a home URL.

## 4. Batch generator (`src/server/social/generate.ts`, `src/lib/social/generate.ts`)

Form: **Goal** (release hype, gig promo, behind the scenes, announcement, fan engagement, throwback; the first two need a release or gig), **Platforms** with **Posts per platform** (1–5; connected ones are pre-ticked), **Tone** (hype, warm, funny, artsy, straight), **Anything to mention**, and **Plan dates** (start day + over how many days, default tomorrow and 14). Planned times are worked out in the browser with `spreadSlots` (evenly spread, at each platform's best hour, in local time) and sent as ISO moments.

`generatePostsAction` checks the AI budget, loads the material (`loadSocialMaterial`: band context, links, EPK, the release with tracks and listen link or the gig with place/doors/price, up to 40 library photos/logos/videos with captions and tags, the 12 most recent posts, recent streams and top tracks), and calls Claude (`AI_TASKS.social`: effort medium, 32k tokens) with `SOCIAL_POST_SYSTEM_PROMPT`, per-platform and per-goal guidance, and structured output (`SOCIAL_OUTPUT_SCHEMA`: platform, title, caption, hashtags, mediaIds, mediaNote). `normalizeGenerated` keeps only the platforms and counts asked for, composes hashtags (deduped, within the platform's limit), clips to limits, makes YouTube titles from the first line when missing, and keeps only real media that suits the platform (one video for YouTube and TikTok video posts; photos only for carousels where videos aren't allowed). The drafts are saved as one batch (`batchId`), and the user lands on Posts with that batch.

## 5. Connections and tokens

- **Sign-in:** `/api/social/connect/<platform>?bandId=` (member+) sets an encrypted state cookie (10 min, scoped to the callback path) and redirects to the platform. `/api/social/callback/<platform>` checks the state, platform, and user, exchanges the code, and saves the connection; errors come back as `?error=` (denied, state, notConfigured, noPages, noChannel, failed).
- **Instagram** uses Instagram API with Instagram Login (`graph.instagram.com`, Business/Creator accounts, no Facebook Page): short-lived → long-lived token (60 days), refreshed during sync once it's 7+ days old.
- **Facebook** uses a long-lived user token to list Pages; one Page connects directly, several go to the picker (choices in a 15-minute encrypted cookie, at most 6 Pages), and the Page token is saved.
- **YouTube** (Google OAuth, offline access, refresh token; falls back to the sign-in Google client) and **TikTok** (Login Kit; refresh token).
- **Tokens are encrypted at rest** (`src/server/crypto/tokens.ts`: AES-256-GCM, `TOKEN_ENCRYPTION_KEY`, format `v1.iv.tag.data`). This was planned for Phase 9 and moved here. `liveConnection` decrypts and refreshes near expiry; an auth error marks the connection **needs reconnect** (alert in the layout, Reconnect button).
- **Disconnect** revokes the token where the platform supports it (YouTube, TikTok) and deletes the connection. Posts and numbers stay.

## 6. Publishing (`src/server/social/publish.ts`, `platforms/*.ts`)

`advancePublish(postId, bandId, mode)` is one publishing step, used by the job and by Post now:
1. **Claims** the post with a conditional update (status allowed for the mode, lease `lockedUntil` free), sets `publishing`, a 5-minute lease, and `attempts + 1`. More than 5 attempts → failed (tooManyAttempts).
2. Loads the live connection (missing → notConnected), the media in order (missing → mediaMissing), re-runs the checks, and builds media for the platform: a **signed link** on our own domain (`/api/social/media/<token>/<file>`, encrypted, 6 hours) for platforms that download files, or a stream from storage (`openRead`) for uploads. Links need a public https `APP_PUBLIC_URL`; otherwise mediaNotPublic.
3. Calls the connector, which returns **done** (posted, with id and URL), **pending** (a resumable `publishState`, checked again in a minute), or an **error** with whether it's safe to retry.
4. done → posted; pending → stays publishing with the state saved; retryable → back off 5 minutes; otherwise → failed with `code: detail`. Auth errors also mark the connection.

**Retries only happen when nothing can have been posted** (rate limits, or errors before the publish call). A timeout during the final publish call fails with "unavailable … check the platform before trying again" rather than risking a double post.

| Platform | How it publishes |
|---|---|
| Instagram | Containers (photo, REELS video, or carousel with children first) → poll `status_code` → `media_publish` → permalink |
| Facebook | `/feed` (text), `/photos` (url + message), or `/videos` (file_url) |
| YouTube | Resumable upload streamed from storage (`privacyStatus` public, category Music); stays private until the Google project is verified |
| TikTok | `creator_info` first (privacy level). Videos: one-piece FILE_UPLOAD (≤ 64 MB); photos: PULL_FROM_URL from the verified domain. Then the publish status is checked until done. `SELF_ONLY` until TikTok audits the app |

**Post now** (any editable status) approves a draft first, then runs one step immediately; a pending result says "still processing" and the job finishes it.

## 7. Analytics (`src/lib/social/analytics.ts`, `AnalyticsView`)

- **Tiles:** followers (sum of latest, change in the period), posts published, engagement per post (likes + comments + shares + saves, measured posts only), coming up.
- **Followers by platform:** month-end lines (carried forward; gaps before the first number), legend, table view, and **At this pace**: a least-squares line through the last 90 days, carried 90 days ahead (needs two numbers 14+ days apart), labeled as a guide.
- **Engagement by month:** stacked bars by platform, table view.
- **Top posts:** by engagement, with platform, date, views.
- **Best days and times:** average engagement by weekday and time block **in the viewer's time zone** (after hydration). Shows after 6 measured posts; "small sample" under 12.
- **What works:** average engagement by kind of post (format), goal, and platform.
- Platform colors are fixed chart slots, so a platform keeps its color everywhere (calendar dots, badges, charts).

**Where the numbers come from:** the daily sync stores followers (`PlatformStatSnapshot`, one per platform per UTC day) and, for posts published by the app in the last 60 days, a `SocialPostMetric` row per day (Instagram insights, Facebook reactions/comments/shares, YouTube statistics, TikTok video query). Manual entries (`manual: true` / `source: manual`) use the same tables.

## 8. Background jobs (`src/server/jobs/functions.ts`)

- `social-scheduled-posts` (cron every 5 minutes): finds up to 100 posts due (scheduled and due, or publishing with an expired lease) and sends one `social/post.publish` event each.
- `social-publish-post` (concurrency 5, **0 Inngest retries**: `advancePublish` does its own safe retries).
- `social-daily-sync` (07:00 UTC): one `social/sync-band` event per band with a working connection.
- `social-sync-band` (concurrency 3, 1 retry): `syncSocialBand` refreshes tokens, followers, and post numbers; records the last sync result on each connection.

## 9. The guide chat

Persona `social_promo` (`SOCIAL_GUIDE_SYSTEM_PROMPT`), slices profile, media, catalog, gigs, social, notes, app. It knows the page's labels, plans posts around releases and shows, reads the numbers, and writes posts for review. Starter prompts in `SOCIAL_GUIDE_STARTER_PROMPTS`. Same `GuidePanel` as Direct Promotion, titled "Social Media guide".

The **`social` context slice** (`renderSocial`): connected accounts (and which need reconnecting), latest followers with the 30-day change, drafts/scheduled/failed counts and posts in the last 30 days, the next 5 scheduled or planned posts (UTC), and average engagement per platform over 90 days. The Band Manager also gets this slice and `get_social_stats`.

## 10. Chat tools (`src/server/ai/tools/social.ts`)

| Tool | Kind | What it does |
|------|------|--------------|
| `get_social_posts` | read | Posts by status/platform within ± N days: caption (clipped), files, times, URL, error, latest numbers |
| `get_social_stats` | read | Follower summary and per-platform posts, measured count, average engagement, formats (UTC; unknown ≠ zero) |
| `get_post_facts` | read | The generator's material for a goal/platforms/release/gig, plus each platform's rules |
| `save_social_posts` | write | Saves up to 12 posts as drafts (one batch if several) after the user confirms. Rejects posts that fail checks or planned times in the past. Returns a link to review them. Members only. |

`save_social_posts` has its own confirmation card (`SocialPostsCard` in `ToolCard.tsx`) listing each post's platform, planned time, title, and caption.

## 11. Data (`prisma/schema.prisma`)

- **`SocialPost`:** band, platform, status, title, body (hashtags included), `mediaIds[]` (ordered), mediaNote, goal, tone, `batchId`, optional release/gig, `scheduledFor`, `publishState` (JSON, resumable), `lockedUntil`, `attempts`, error, `postedAt`, `postedVia` (api/manual), external id and URL, aiDrafted, creator. **One post per platform** (the plan had one post with several platforms); a batch groups them. Indexes for the views, the calendar, and the due query.
- **`SocialPostMetric`:** post, day, views/likes/comments/shares/saves (nullable), source; unique per post and day.
- **`PlatformConnection`** gains encrypted `accessToken`/`refreshToken`, `tokenExpiresAt`, `scopes[]`, `needsReconnect`, `connectedById`. **`PlatformStatSnapshot`** gains `manual`.
- Migration: `npm run db:migrate -- --name social_promotion`.

## 12. Code map

| Area | Files |
|------|-------|
| Config | `config/social.ts` (routes, tabs, params, platforms, goals, tones, statuses, views, limits, generator, calendar, publishing, analytics, OAuth endpoints and scopes), `config/integrations.ts` (job events, schedules, limits), `config/ai.ts` (`AI_TASKS.social`, social context limits), `config/ai_prompts.ts` (post writer, guide, labels, tool text), `config/copy.ts` (`SOCIAL_*_COPY`) |
| Pure helpers | `src/lib/social/posts.ts` (formats, checks, captions, hashtags, `socialCreateHref`), `schedule.ts` (local days, slots, weeks), `analytics.ts`, `generate.ts` (prompt, schema, normalizing); `src/lib/client/useHydrated.ts` |
| Server | `src/server/social/`: `schema.ts`, `posts.ts` (writes), `queries.ts` (reads, chat context), `actions.ts` (server actions), `generate.ts`, `publish.ts`, `connections.ts` (save, refresh, sync, disconnect), `oauth.ts` (app URL, state, media links), `pages.ts` (Facebook Page choices), `http.ts` (requests and error kinds), `platforms/` (`instagram.ts`, `facebook.ts`, `meta.ts`, `youtube.ts`, `tiktok.ts`, `types.ts`, `index.ts`); `src/server/crypto/tokens.ts`; storage `openRead` (local and R2) |
| Routes | `src/app/(app)/promotion/social/` (layout, Posts, `posts/[postId]`, calendar, create, analytics, connections); `src/app/api/social/connect/[platform]`, `callback/[platform]`, `media/[token]/[name]` |
| Components | `src/components/social/`: `PostsView`, `PostEditor`, `PublishPanel`, `MetricsPanel`, `MediaPicker` (+ `MediaThumb`), `SocialCalendar`, `CreateView`, `AnalyticsView`, `FollowersDialog`, `ConnectionsView`, `PlatformBadge` (+ `PlatformDot`, `PostStatusChip`), `text.ts`; `ToneChip` gained a `danger` tone |
| AI | `src/server/ai/tools/social.ts`, persona `social_promo`, `social` slice in `context.ts`, `SocialPostsCard` |

## 13. Config, copy, and environment

All text is in `config/copy.ts` (`SOCIAL_COPY`, `SOCIAL_POSTS_COPY`, `SOCIAL_EDITOR_COPY`, `SOCIAL_PROBLEM_COPY`, `SOCIAL_PUBLISH_COPY`, `SOCIAL_ERROR_COPY`, `SOCIAL_CREATE_COPY`, `SOCIAL_CALENDAR_COPY`, `SOCIAL_ANALYTICS_COPY`, `SOCIAL_METRICS_COPY`, `SOCIAL_CONNECTIONS_COPY`, `SOCIAL_MEDIA_PICKER_COPY`, `SOCIAL_GUIDE_COPY`, `SOCIAL_PROMOTE_COPY`).

Environment (all optional; `.env.example` explains each): `TOKEN_ENCRYPTION_KEY`, `APP_PUBLIC_URL`, `META_APP_ID`/`META_APP_SECRET` (Facebook), `INSTAGRAM_APP_ID`/`INSTAGRAM_APP_SECRET`, `YOUTUBE_CLIENT_ID`/`YOUTUBE_CLIENT_SECRET` (fall back to `AUTH_GOOGLE_*`), `TIKTOK_CLIENT_KEY`/`TIKTOK_CLIENT_SECRET`. Redirect URI per platform: `<APP_PUBLIC_URL>/api/social/callback/<platform>`. A platform's Connect button appears when its keys and the token key are set.

## 14. Known gaps

- **Not tested against a live database, the Anthropic API, or any platform.** The publishing code follows each platform's current docs (Graph API v26.0, Instagram Login, YouTube Data API v3, TikTok Content Posting API) but has never made a real call. Test with real accounts before relying on it.
- Platform review: Meta App Review (Facebook/Instagram for other people's accounts), TikTok audit (until then posts are private), and Google verification (until then YouTube uploads are private).
- Facebook post numbers don't include views (Meta deprecated the old impressions metrics); Instagram uses `views`.
- No Stories, no first comment, no Facebook carousels, no TikTok drafts (inbox) mode, no chunked TikTok uploads (> 64 MB must be posted by hand), no X/Threads/Bluesky.
- Only posts published by the app get synced numbers; posts made by hand need **Log numbers**.
- Best times use the viewer's time zone; the chat and `get_social_stats` use UTC (and say so). Followers are one snapshot per UTC day.
- No preview of how the post looks on each platform beyond the checks.

## 15. Tests

`tests/social.test.ts` (27 tests): token encryption (round trip, tamper, wrong key, key length, sealed JSON); formats and platform checks, caption limits, hashtag counting and composing, titles, TikTok upload limit, generator links; schedule helpers (slots, moving days, weeks, day parsing); analytics (engagement, averages, best times, follower summary and month rows, projection); generator prompt and normalizing; OAuth state and signed media links; publish error format; the `social` chat context. `tests/chat.test.ts` now checks `social_calendar` is linkable and `settings` isn't.
