# 4 - Music Manager (Catalog, Stats, CSV Import, Spotify)

**Phase:** 3 · **Built:** 2026-12-10 · **Plan:** `Plans/1 - Initial Development Plan.md` §8 Phase 3

The band's releases and tracks, the numbers for every song, and the ways those numbers get in: CSV reports, hand entry, and a Spotify link for the catalog itself. The Band Manager reads all of it.

---

## 1. What the user sees

Route `/music`, with four tabs (`MUSIC_TABS` in `config/music.ts`):

| Tab | Route | What it does |
|-----|-------|--------------|
| Catalog | `/music` | Release grid (artwork, type, year, track count, 12-month streams). "New release". "Tracks without a release" (created by imports) with a release picker to move them. |
| Stats | `/music/stats` | Metric (streams / sales / revenue) and period (3, 6, 12, 24 months) in the URL. Tiles, monthly bars stacked by platform, totals by platform, top tracks, and a comparison of up to 8 tracks. Every chart has a table view. |
| Import | `/music/import` | CSV wizard and past imports with Undo. |
| Spotify | `/music/spotify` | Find the band's artist (name, link, or URI), link it, Sync now, Unlink. |

**Release page** `/music/releases/[id]`: artwork (choose from the media library or upload), details (type, date, label, UPC, notes), edit, delete (two-step; deletes its tracks and their stats), tracklist (add, edit, reorder, remove, "add numbers", open in Stats), and a 12-month streams chart by platform.

**Roles:** viewers see everything read-only; members and owners can edit, import, and link Spotify.

## 2. Data

| Model | Notes |
|-------|-------|
| `Release` | `type` (single/ep/album/compilation), `releaseDate` (date only), `upc`, `label`, `notes`, `artworkAssetId` → `MediaAsset` (SetNull) or `artworkUrl` (Spotify image), `spotifyId` (unique per band). |
| `Track` | `releaseId` optional (Cascade), `position`, `isrc` (stored without hyphens), `durationSec`, `spotifyId` (unique per band). |
| `TrackStatSnapshot` | One row per track × platform × granularity (day/month) × date × **source**. Counts are for that period (not running totals): `streams`, `sales`, `revenue` (Decimal 14,6) + `currency`, `popularity` (Spotify level, when available). `importId` → `StatImport` (SetNull). |
| `StatImport` | One CSV upload (source, file name, row counts, who). Undo deletes the rows it still owns. |
| `PlatformConnection` | The band's Spotify artist (`accountId`, name, image, last sync result). Unique per band + platform. |
| `PlatformStatSnapshot` | Artist followers/popularity per day (only when Spotify sends them). |

Platforms are config ids (`STAT_PLATFORMS`: spotify, apple_music, youtube, amazon_music, bandcamp, tidal, deezer, other). Unknown ids count as "other".

## 3. How numbers are combined (`src/lib/music/stats.ts`)

- A month's value = the sum of that month's rows (daily rows add up).
- **Overlapping sources:** for each track × platform × month, only the highest-priority source that has the metric counts (`STAT_SOURCES` priorities: hand entry > Spotify for Artists > DistroKid = Bandcamp > generic CSV > Spotify sync). So a DistroKid report and a Spotify for Artists export of the same Spotify streams aren't added together, while DistroKid can still supply the revenue that Spotify for Artists lacks.
- **Revenue** adds up only rows in `DEFAULT_CURRENCY` (USD); other currencies are named in a note. Song stats stay unconverted; converted money totals live in Costs & Revenue (Phase 4).
- Everything is pure and unit-tested; the server loads rows (`loadStatInputs`) and the pages/AI tools shape them.

## 4. CSV import

Flow (`ImportWizard.tsx` → `importStatsAction` in `src/server/music/import.ts`):

1. **Source preset** (`IMPORT_PRESETS`): Spotify for Artists, DistroKid, Bandcamp, or Any CSV (with a downloadable template). Each preset lists header names to look for per field, the grouping (day or month), a default platform, and what "quantity" means.
2. **File** is read and parsed **in the browser** (`src/lib/music/csv.ts`: quotes, embedded line breaks, CRLF, BOM, `,` `;` or tab). Limits: 50 MB file, 100,000 rows.
3. **Columns:** the preset's guesses are shown as selects the user can fix. If there's no platform/date/song column, the user picks one platform / month / song for every row. A 5-row preview shows the mapped columns.
4. **Check:** the browser sends only the mapped columns (Vercel caps request bodies at 4.5 MB; `next.config.ts` allows 4.4 MB for server actions). The server parses again, normalizes (`src/lib/music/importer.ts`), matches songs to tracks (**ISRC first, then title** ignoring case, accents, punctuation, and "feat." credits), and reports: rows, numbers to save, songs matched, songs not in the catalog, skipped rows and why.
5. **Import:** optionally creates missing songs as tracks without a release, then upserts rows in batches. Re-importing the same period from the same source replaces those numbers.
6. **Save to** (Phase 4): "Song numbers in Music → Stats" and/or "Earnings as revenue in Costs & Revenue" (needs an earnings column). The ledger side is described in `Features/5 - Costs & Revenue (Ledger, Overview, Projections).md` §4.

Notable parsing rules: numbers like `1,234`, `$3.84`, `3,84`, `(1.20)`; dates like `2026-03-14`, `2026-03`, `3/14/26 10:13pm` (US order), `March 2026`. Store names map to platforms and to streams vs. sales (`STORE_ALIASES`: iTunes → Apple Music **sales**, Bandcamp → sales, others → streams). Revenue in a second currency within one row group is skipped and counted.

**Undo** (`undoImportAction`) deletes the import's rows (and, since Phase 4, its ledger entries) unless a later import took them over.

The preset column names reflect the usual export headers as of late 2026, unverified against live exports. If a service renames a column, users can remap it in the wizard; add the new name to the preset.

## 5. Spotify

`src/server/integrations/spotify/`:

- `client.ts`: Client Credentials token (cached, renewed a minute early), `spotifyGet` with retries on 429/5xx using `Retry-After` (gives up past 30 s), paging helper, search, artist, artist albums, album, single track.
- `sync.ts` (`syncSpotifyCatalog`):
  - Updates the artist name/image; stores followers/popularity if present.
  - Lists the artist's albums, singles, and compilations (not "appears on"), up to 100.
  - **New** Spotify releases: if a hand-made release has the same UPC or title, it's linked; otherwise a release is created (Spotify "single" with 4+ tracks → EP). Tracks: same idea, and loose tracks (from imports) with a matching title are moved onto the release.
  - **Known** releases: only links and artwork URL are refreshed (track lists are re-read only if the release has no tracks).
  - Fields the band already filled are never overwritten.
  - **ISRCs** come from single-track lookups for tracks missing one (max 250 per sync, 4 at a time). If Spotify returns `popularity`, it's recorded daily and the remaining tracks are looked up too.
  - Records the outcome on the connection (`lastSyncOk`, `lastSyncDetail`); errors are re-thrown to the caller.
- `actions.ts`: search (also accepts an artist link, `spotify:artist:` URI, or id), link (then first sync), sync now, unlink (releases and tracks stay, with their Spotify ids, so relinking won't duplicate them).
- The Spotify page sets `maxDuration = 300` so "Sync now" has time.

**Daily sync:** Inngest (`src/server/jobs/functions.ts`). `spotify-daily-sync` runs at 06:00 UTC and fans out one `music/spotify.sync-band` event per linked band; `spotify-sync-band` syncs with concurrency 2 and 2 retries. Served at `/api/inngest`.

**Spotify's 2026 limits** (Development Mode, from Spotify's February 2026 migration guide): no artist followers/popularity, no track/album popularity, no "Get Several" endpoints, search max 10 per page, and the app owner needs Premium. Spotify also said it's moving away from Client Credentials for metadata. If that happens, the client will need a user sign-in (the connection model already has room for it).

## 6. Band Manager integration

- Context slice `catalog` (`loadCatalogContext`): release/track counts, the 5 most recent releases, 12-month totals (streams, sales, revenue), top 5 tracks by streams, whether Spotify is linked, the last import date, and other currencies not included.
- Tools (`src/server/ai/tools/music.ts`, all read-only):
  - `list_catalog`: releases with tracks (length, ISRC presence, 12-month streams).
  - `get_track_stats(track, months?)`: totals, by platform, and by month for each metric; popularity if known. Unknown or ambiguous titles return candidates with ids.
  - `compare_tracks(tracks[2–8], metric, months?)`.
- The prompt tells the AI that missing months/platforms are unknown (not zero) and that Spotify doesn't share followers/popularity.
- `link_to_page` can open `music`, `music_stats`, `music_import`, `music_spotify`.

## 7. Charts

`src/components/music/charts/Charts.tsx` (Recharts 3), shaped on the server by `src/lib/music/chartData.ts`.

- Colors: `chart1`–`chart8` theme tokens, a categorical palette validated for color-blind separation against both surfaces. Some light-mode colors are under 3:1 contrast, which is why every chart has a table view and legends/labels carry the names.
- A platform always uses its slot from `STAT_PLATFORMS`; compared tracks use their slot in `?tracks=` (gaps like `a,,c` keep colors stable when one is removed).
- No dual axes: the metric switch changes the whole page.

## 8. Config

- `config/music.ts`: tabs, release types, limits, ISRC/UPC patterns, platforms, store aliases, sources and priorities, metrics, ranges, currency, compare limits, chart sizes, import limits/fields/presets/template, CSV delimiters, date-parsing tokens, title-matching rule.
- `config/integrations.ts`: Spotify endpoints, URL patterns, limits, album-type mapping; Inngest app id, route, events, schedule, limits.
- `config/copy.ts`: `MUSIC_COPY`, `RELEASE_COPY`, `ARTWORK_COPY`, `TRACK_COPY`, `MANUAL_STAT_COPY`, `STATS_COPY`, `IMPORT_COPY`, `SPOTIFY_COPY`.
- `config/theme.ts`: `chart1`–`chart8`, `CHART_SERIES_KEYS`. `config/ui_config.ts`: `DISPLAY_LOCALE`, `COMPACT_NUMBER_FROM`.
- Env: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `INNGEST_DEV`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`.

## 9. Known gaps

- Not tested against a live database, Spotify, or Inngest.
- No per-track page; no listeners/saves metrics; no artist-level CSV stats (Spotify for Artists audience timeline).
- Album-level Bandcamp sales only count if the item name matches a track title (otherwise listed as unmatched).
- Song stats total one currency (USD); the Costs & Revenue ledger converts.
- The import upserts row by row in batched transactions (fine for typical reports; very large files take a while).
- Revenue per release is shown in Costs & Revenue → Overview (from ledger entries linked to releases).

## 10. Tests

`tests/music.test.ts`: CSV parsing, number/date/ISRC/title/store parsing, the DistroKid, Bandcamp, Spotify for Artists, and generic presets, track matching, monthly totals with source priority and currency, month ranges, chart slots, comparison slots, release/track/manual-stat validation, durations, Spotify link parsing and date/type mapping, AI page links, and the catalog context text.
