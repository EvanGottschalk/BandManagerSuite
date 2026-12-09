# Feature 2: Band Profile (Details, Lineup, Media, EPK, AI Bio)

**Phase:** 1 · **Built:** 2026-12-08 · **Status:** Code complete. Not yet tested against a live database, R2, or the Anthropic API.

The Band Profile is the band's single source of truth. Everything the AI writes later (Band Manager advice, pitches, social posts) reads from it. It has three tabs, a completeness meter that nudges bands to fill it in, AI help writing the bio, and a public electronic press kit (EPK).

---

## 1. What the user sees

**Band Profile** in the sidebar (under "More" on mobile) opens a page header, then pill tabs:

| Tab | Route | Contents |
|---|---|---|
| Details | `/profile` | Profile form on the left. Completeness meter and EPK card on the right (above the form on mobile). |
| Members | `/profile/members` | The lineup: add, edit, remove, and reorder people in the band. |
| Media | `/profile/media` | Media library: filter by type, upload, preview, edit, download, delete. |

### Details tab
- **Form sections** (outlined cards):
  - **Basics:** band name, tagline, based in, formed in, genres.
  - **Bio:** short bio and full bio, each with AI buttons.
  - **Story and direction:** influences and goals. Goals are private; they help the AI give advice.
  - **Contact and links:** a booking/press email, plus one field per platform in `LINK_PLATFORMS`.
- **Saving:** a sticky save bar at the bottom of the form, which sits above the mobile tab bar on phones. It shows "Saved" or the first error, and each field shows its own error too.
- **AI bio buttons:**
  - "Write with AI" writes a new bio from the saved profile and lineup.
  - "Tighten with AI" edits the text currently in the box. It is disabled while the box is empty.
  - The result replaces the box's text. "Undo" restores the previous text. Nothing is saved until the user clicks Save.
  - While the AI works, the three-dot loader shows and the box is read-only.
- **Completeness meter:**
  - Shows a percentage and a bar: red below 40%, purple below 80%, green from 80%.
  - Lists the missing items as chips. Checks and weights are in `COMPLETENESS_CHECKS` (`config/band_profile.ts`).
- **EPK card:**
  - Shows a Live or Not published status.
  - When live, it shows the public URL with a Copy link button and an "Open EPK" button.
  - Only owners can publish or unpublish. Members and viewers see a note saying so.

### Members tab
- Each member shows as a card with name, role (in purple), and bio.
- Up and down arrows reorder members. The order is used on the EPK.
- Edit opens a modal: a centered dialog on desktop, a bottom sheet on phones.
- Remove is a two-step button (trash icon, then "Confirm remove"), so no browser confirm dialog is needed.
- The lineup is limited to `MEMBER_FORM_LIMITS.maxMembers` people.

### Media tab
- **Filter chips:** All, Photos, Logos, Audio, Video, Documents, each with a count.
- **Upload Files:** opens the file picker (several files at a time). Each file shows a progress bar, and failures show as dismissible error notices.
- **Card previews by kind:**
  - Images show as image previews; logos are contained rather than cropped.
  - Video gets an inline player.
  - Audio shows an icon and a player.
  - PDFs show a document icon.
- **Card details:** caption (or the file name), kind and size, an "In EPK" badge, tags, and Download / Edit / Delete buttons.
- **Edit dialog:**
  - Type: switch between Photo and Logo, when the file type allows it.
  - Caption and tags.
  - "Include in press kit" checkbox.
- **When storage isn't configured,** the tab shows a "File storage isn't set up" empty state instead.

### Public EPK: `/epk/<band slug>`
- Not inside the app shell, and no sign-in is needed. It returns 404 unless an owner has published it.
- **Header:**
  - The first EPK photo as a wide hero image.
  - The EPK logo, band name, and tagline.
  - Location, genres, and formed year.
  - Link pills, in config order.
- **Sections, each shown only when it has content:**
  - About: the full bio, or the short bio if there's no full one.
  - Lineup.
  - Photos, each with a download button (up to `EPK_MAX_PHOTOS`).
  - Press assets: the logo plus audio, video, and documents, with download buttons.
  - Booking and press: a mailto button.
- **Footer:** the BandManagerSuite wordmark and the "Made by Night Delay" credit.
- **Page title and description:** "`<Band>` · Press kit", with the short bio (or the tagline) as the description.

### Roles

| Action | Viewer | Member | Owner |
|---|---|---|---|
| See profile, lineup, media | ✅ | ✅ | ✅ |
| Edit profile, lineup, media; use AI bio | read-only notice | ✅ | ✅ |
| Publish / unpublish EPK | – | – | ✅ |

Every server action checks the role itself through `authorizeBand(bandId, minRole)` (`src/server/auth/guard.ts`). It also scopes every record lookup by `bandId`, so changing the ids in a request can't reach another band's data.

---

## 2. Data model (Prisma)

| Model | Purpose |
|---|---|
| `BandProfile` (extended) | Phase 0 fields, plus `tagline`, `contactEmail`, and `epkPublished`. `links` is a JSON object keyed by platform id. |
| `BandMember` | A person in the lineup: `name`, `role`, `bio`, `sortOrder`. Not an app user: app access is `Membership`. |
| `MediaAsset` | Holds the file's metadata (the file itself lives in object storage). Fields: `kind` (photo, logo, audio, video, document), `status` (pending, ready), `storageKey` (unique), `fileName`, `contentType`, `sizeBytes`, `caption`, `tags[]`, `inEpk`, and `uploadedById`. |

`links` is user-controlled JSON, so it's always read through `readProfileLinks()`. That function keeps only known platforms with valid http(s) URLs.

---

## 3. Media upload flow

Browsers upload directly to storage with short-lived signed URLs. This keeps large audio and video files out of server functions, which have request-size limits on Vercel.

1. **Check in the browser.** The client checks the type and size against `config/media.ts` and shows errors right away.
2. **Start the upload** with `startMediaUploadAction(bandId, {fileName, contentType, sizeBytes})`. It:
   - checks the user's role, the file type, and the size again on the server;
   - cleans up stale pending uploads;
   - creates a `pending` MediaAsset;
   - returns a signed PUT URL.
3. **Upload the file.** The browser PUTs the file to that URL. It uses XHR, so it can show upload progress.
4. **Confirm** with `finishMediaUploadAction`. It checks the stored object exists and is the declared size (`head`), then marks the asset `ready` and refreshes the page. If the object is missing or the wrong size, it deletes the object and the record.
5. **If the PUT fails,** `cancelMediaUploadAction` removes the pending record.

**Storage keys:** `bands/<bandId>/<assetId>/<safe-file-name>`. The asset id is generated before the database insert so the key can include it.

**Downloads:**
- The app renders a signed GET URL for viewing and a second one with `Content-Disposition: attachment` for downloading.
- These URLs last `MEDIA_DOWNLOAD_URL_TTL_SECONDS`.
- The bucket itself stays private.

### Storage drivers (`src/server/storage/`)

| Driver | When | How |
|---|---|---|
| `r2` | `STORAGE_DRIVER=r2` and all `R2_*` vars set | S3 client pointed at R2, with presigned PUT and GET URLs. The bucket needs a CORS rule (see `.env.example`). |
| `local` | `STORAGE_DRIVER=local`, not a production build | Files go in `.data/uploads` (git-ignored), served by `src/app/api/storage/local/route.ts`. URLs are HMAC-signed with `AUTH_SECRET` (`signing.ts`). The signature covers the operation, key, content type, expiry, and download name. The route returns 404 in production. |
| none | Anything else | `getStorage()` returns null and the Media tab shows the setup message. |

---

## 4. AI bio (`src/server/ai/`)

- **`client.ts`:**
  - A lazy Anthropic client. It reads `ANTHROPIC_API_KEY`, or an `ant auth login` profile in local development.
  - `aiErrorMessage()` turns SDK errors into friendly text: not configured, rate-limited or overloaded, or generic. The full error is logged on the server.
- **`context.ts`:** `buildBandContext()` writes the band's profile and lineup as plain text, with each field capped at `AI_CONTEXT_FIELD_MAX_CHARS`. Only facts the band entered go in. Phase 2's context builder grows from this.
- **`bio.ts`:**
  - `buildBioPrompt()` combines the mode instruction, the length guidance, and the band context. When tightening, it also includes the draft being edited.
  - `generateBio()` calls `claude-opus-5-5` (`config/ai.ts`) with `effort: medium` and the server-side refusal fallback (`fallbacks: "default"`). It checks `stop_reason`: `refusal` and `max_tokens` each get their own messages.
- **`actions.ts`:** `generateBioAction()` checks the role, reads the band's **saved** profile, calls the model, and cuts the result to the field's character limit.
- **Prompts:** `config/ai_prompts.ts`. The system prompt forbids inventing facts such as press quotes, achievements, or releases.

---

## 5. Files

| Area | Files |
|---|---|
| Config | `config/band_profile.ts` (tabs, link platforms, limits, completeness, EPK), `config/media.ts` (kinds, MIME types, size limits, storage), `config/ai.ts`, `config/ai_prompts.ts`. Interface text is in `config/copy.ts` (`PROFILE_COPY`, `BIO_AI_COPY`, `AI_ERROR_COPY`, `COMPLETENESS_COPY`, `MEMBERS_COPY`, `MEDIA_COPY`, `EPK_COPY`, `FORM_COPY`, `BYTE_UNITS`). |
| Pure logic | `src/lib/profile/completeness.ts`, `src/lib/profile/links.ts`, `src/lib/media.ts`, `src/lib/format.ts`, `src/lib/genres.ts` (`parseList`, `joinGenres`) |
| Server | `src/server/profile/{schema,actions,queries}.ts`, `src/server/members/{schema,actions}.ts`, `src/server/media/{schema,actions}.ts`, `src/server/storage/*`, `src/server/ai/*`, `src/server/auth/guard.ts`, `src/server/forms.ts` |
| Routes | `src/app/(app)/profile/{layout,page}.tsx`, `profile/members/page.tsx`, `profile/media/page.tsx`, `src/app/epk/[slug]/page.tsx`, `src/app/api/storage/local/route.ts` |
| Components | `profile/{ProfileTabs,ProfileForm,BioField,CompletenessMeter,EpkCard,MembersManager}.tsx`, `media/{MediaLibrary,MediaPreview,MediaEditForm}.tsx` + `useMediaUpload.ts` |
| New shared UI | `ui/TextArea.tsx`, `ui/Modal.tsx` (Radix Dialog, sheet on mobile), `ui/Notice.tsx`, `ui/FieldText.tsx`, `ui/fieldStyles.ts`. TextField now uses the shared field styles. |
| Tests | `tests/profile.test.ts`, `tests/media.test.ts`, `tests/ai.test.ts` |

---

## 6. Setup

1. **Database migration** (new tables and columns): `npm run db:migrate -- --name band-profile`. If Phase 0's `init` migration was never created, one migration covering both is fine.
2. **AI:** set `ANTHROPIC_API_KEY` in `.env`, or run `ant auth login` once for local development.
3. **Storage:**
   - For development, set `STORAGE_DRIVER=local` (it needs `AUTH_SECRET`).
   - For production, set `STORAGE_DRIVER=r2` and the four `R2_*` values, and add the CORS rule described in `.env.example`.

---

## 7. Verification

- **Passed:** typecheck, lint (including the config-paradigm rules), 49 unit tests, and the production build.
- **Unit tests cover:** completeness scoring, link validation and ordering, profile form parsing, media kinds and size limits, safe file names (including path traversal), storage keys, Content-Disposition, signed-URL tamper and expiry checks, and the AI prompt and context builders.
- **Smoke test:** the profile routes redirect to sign-in when signed out, and the local storage route returns 404 when the local driver is off.
- **Not yet tested end to end:**
  - saving the profile;
  - adding and removing lineup members;
  - uploading, editing, and deleting media;
  - publishing and viewing the EPK;
  - AI bio calls.

  These need a database. Uploads also need storage, and AI calls need an API key.

---

## 8. Known gaps and follow-ups

- **Media display:**
  - Images display at their original size, scaled by CSS. Thumbnails could be generated later.
  - The local driver has no HTTP range support, so you can't seek in audio or video during local development. R2 supports seeking.
- **Lineup:** members have no photos yet.
- **EPK:**
  - No custom slug, and no analytics showing who viewed it.
  - Its signed media URLs expire after an hour, so a long-open tab needs a refresh.
- **AI:**
  - There's no per-user rate limit yet (Phase 9).
  - Bio generation isn't streamed. Bios are short, and the three-dot loader covers the wait.
- **Housekeeping:** pending uploads that never finish are cleaned up on the band's next upload, not on a schedule (an Inngest job could do this in Phase 3+).
