# 7 - Direct Promotion (Contacts, Campaigns, AI Pitches, Sending, Guide)

**Phase:** 6 · **Built:** 2026-12-14 · **Plan:** `Plans/1 - Initial Development Plan.md` §8 Phase 6

Personal outreach to the people who can help a band: journalists, reviewers, bloggers, radio hosts, playlist curators, labels, bookers, and promoters. The band keeps a contact list, runs campaigns (one push, one goal), has Claude write a personal email to each person, sends or schedules them, and follows up. A guide chat beside the page teaches the process and can do the setup work.

---

## 1. What the user sees

Route `/promotion/direct`, with three tabs (`DIRECT_TABS` in `config/outreach.ts`). The layout (`src/app/(app)/promotion/direct/layout.tsx`) adds the header, the tabs, and the **guide panel**.

| Tab | Route | What it does |
|-----|-------|--------------|
| Campaigns | `/promotion/direct?archived=1&new=` | A card per campaign: goal icon, linked release or gig, dates, a stage bar, people per stage, reply rate, and badges for follow-ups due, drafts to review, and scheduled emails. "New campaign" opens the campaign dialog. Archived campaigns are behind a toggle. `?new=release:<id>` or `?new=gig:<id>` opens the dialog pre-filled (from a release or gig page). |
| Contacts | `/promotion/direct/contacts?q=&type=&genre=&where=&tag=&page=&new=1` | Search plus type, genre, location, and tag filters. Table from `md` up (name and outlet, type, location, genres, campaigns, last contacted), a list on phones; 50 per page. Checkboxes select rows, the page, or "all N matching", and the selection bar adds them to a campaign (up to 200 at a time). "Add contact" and "Import CSV". |
| Follow-ups | `/promotion/direct/follow-ups` | **Didn't send** (failed emails, with the reason), **Follow-ups due** (overdue, today, and the next 3 days, with stage, last email, and whether a draft is ready), **Scheduled to send** (with Cancel). Each row opens the conversation. |

**Campaign page** (`/promotion/direct/campaigns/[campaignId]?view=&thread=`):
- Header: name, link, dates, brief (or a nudge to add one). Edit, Archive/Unarchive, Delete (two-step; contacts stay).
- Tiles: people, contacted, replied %, won.
- **Board** (default): a Kanban column per stage, To pitch → Pitched → Followed up → Replied → Won → Lost. Columns keep a fixed width and scroll sideways. Cards show the type and outlet, do-not-contact or no-email, emails sent, the waiting email's state (draft, AI draft, scheduled time, failed), and the follow-up date. Drag a card or use its move menu to change the stage (optimistic). Clicking a name opens the conversation.
- **Review drafts**: every waiting draft (or failed send) with its editor, one under another: read, edit, send or schedule, next.
- **Add contacts**: a dialog that searches contacts not in the campaign yet (by text and type), with checkboxes. Do-not-contact people can't be picked.
- **Draft pitches**: the batch dialog (see §4).
- `?thread=<id>` opens that conversation (used by links from Follow-ups, contacts, chat cards, and the Gigs hand-off).

**Conversation dialog** (`ThreadDialog`):
- Contact line and a link to the contact page; notices for do-not-contact and no email.
- **Stage** select and **Follow up on** date.
- **Messages**: every pitch, follow-up, and logged reply, oldest first, with when and how it was sent (from the app, or by hand). Long ones collapse.
- **The waiting email** in the draft editor (see below), or "Write a pitch" / "Write a follow-up" when there's none.
- **Log a reply**: date, subject (defaults to "Re: …"), and the text they sent. Moves an open conversation to Replied, clears the reminder, and cancels scheduled emails.
- **Notes**, and **Remove from campaign** (two-step).

**Draft editor** (`DraftEditor`, used in the conversation and in Review drafts):
- "Anything to mention" plus **Write with AI** / **Redraft with AI**.
- Subject and body. An AI draft is labeled until edited.
- **Send** (sending set up, contact has an email, not do-not-contact). Unsaved edits are saved first.
- **Schedule**: a date and time in the browser's time zone (up to 60 days ahead); a scheduled email shows its time and **Cancel schedule**.
- **Save draft**, **Discard** (two-step).
- **Open in email app** (`mailto:` with subject and body) and **Mark as sent**, for sending from the band's own email.

**Contact page** (`/promotion/direct/contacts/[contactId]`): type, outlet, location, the venue it belongs to (if any); Email / Call / Website buttons; genres, tags, notes; Edit, Mark do not contact / Allow contact again, Delete (two-step; their conversations go too). **Campaigns**: each conversation with its stage, messages, follow-up, last email, and "Open conversation". "Add to campaign" picks from active campaigns they're not in.

**Import** (`/promotion/direct/contacts/import`, members only): choose a CSV, TSV, or TXT file (up to 2 MB, first 2,000 rows read). Columns are matched by name and can be changed; "Type for rows without one" sets the fallback. **Check the file** previews: rows ready, rows left out and why (no name or outlet, email that doesn't look right, already in your contacts), and the first 8 contacts. **Import** saves them. A template CSV can be downloaded.

**Setup notices** (Campaigns, campaign page, Follow-ups): sending isn't turned on (send from your own email and mark as sent), or there's no contact email in Band Profile (replies need somewhere to go).

**Elsewhere in the app:**
- Release page → **Start a press campaign**; gig page → **Start a press campaign** (upcoming gigs).
- Gigs **Draft pitch** dialog → **Save to Direct Promotion** (see Gigs doc §4).

**Roles:** viewers see everything (and can read the guide's chats) but can't change anything. Members and owners can do everything.

## 2. Stages and follow-ups (`config/outreach.ts`, `src/lib/outreach/outreach.ts`)

| Stage | Meaning | Open? |
|-------|---------|-------|
| To pitch | In the campaign, nothing sent | — |
| Pitched | First email sent | yes |
| Followed up | At least one follow-up sent | yes |
| Replied | They answered | no |
| Won | They said yes (review, play, add, booking) | no |
| Lost | No, or no answer after the last follow-up | no |

- **Sending moves the stage forward, never back** (`stageAfterSend`): a pitch moves To pitch → Pitched; a follow-up moves To pitch/Pitched → Followed up. Later stages stay.
- **Reminders** (`nextFollowUp`, `FOLLOW_UP_RULES`): a pitch sets "follow up on" 7 days later; a follow-up sets 10 days later, until 2 follow-ups have gone out, then none. The user can change or clear the date.
- Moving to Replied, Won, or Lost (or logging a reply) clears the reminder and cancels scheduled emails.
- **Due** = follow-up date today or earlier on an open conversation in an active campaign. "Soon" = the next 3 days.

## 3. Data (`prisma/schema.prisma`)

| Model | Notes |
|-------|-------|
| `Contact` | Gains `genres String[]`, `location String?`, `optedOut Boolean` (do not contact), and an index on `[bandId, email]`. Shared with Gigs. |
| `Campaign` | `name`, `goal` (`CampaignGoal`: release, gig, general), `releaseId?` / `gigId?` (SetNull; only the one matching the goal is kept), `brief?`, `startDate?` / `endDate?` (days), `archived`, `createdById`. |
| `OutreachThread` | One contact in one campaign (`@@unique([campaignId, contactId])`, both Cascade). `stage` (`OutreachStage`), `followUpOn?` (day), `lastSentAt?`, `notes?`. |
| `OutreachMessage` | `kind` (`pitch`, `follow_up`, `reply`), `status` (`draft`, `scheduled`, `sending`, `sent`, `failed`, `canceled`), `subject`, `body`, `toEmail?`, `scheduledFor?`, `sentAt?`, `sentVia?` (`email` from the app, `manual`), `providerId?` (Resend id), `error?` (a send problem code), `aiDrafted`, `createdById?`. Indexed on `[status, scheduledFor]` for the scheduler. |

- A conversation has **at most one draft**. A failed send stays editable and can be sent again.
- Sent, sending, and scheduled messages can't be deleted; drafts, failed, and canceled ones can.
- **Duplicate emails** (any case) are refused when saving a contact and skipped on import, in app code (no unique constraint, since venue contacts may predate it).
- Limits (`OUTREACH_LIMITS`): 500 campaigns, 500 people per campaign, 50 sends per band per day, 200 added at once, 12 genres and 12 tags (40 chars each), and text lengths. Contacts keep Gigs' 5,000 limit.

## 4. AI pitch writer

- `loadOutreachMaterial(bandId, threadId, {kind, notes})` (`src/server/outreach/pitch.ts`) gathers:
  - the band's profile context, contact email, EPK link (if published), and profile links
  - the campaign (name, goal, brief) and its release (title, type, date, tracks, Spotify link) or gig (date, name, place, billing)
  - the contact (name, type, outlet, location, genres, notes)
  - streams and top 3 tracks for the last 12 months
  - the last 6 sent messages and replies, oldest first (1,500 characters each)
  - the user's notes
- `buildOutreachPrompt` (`src/lib/outreach/pitch.ts`) adds **guidance per contact type** (`OUTREACH_TYPE_GUIDANCE`: what a reviewer, a playlist curator, a booker… wants) and the instructions for a pitch (100–180 words) or a follow-up (50–90 words, refers to the earlier email, adds one new thing).
- Claude (`AI_TASKS.outreach`, `OUTREACH_PITCH_SYSTEM_PROMPT`) replies with a `Subject:` line and the body; `parsePitch` splits them. Usage is recorded as task `outreach`, and the monthly AI budget is checked first.
- **Write with AI** (`draftWithAiAction`) saves the result as the conversation's draft, marked `aiDrafted`.
- **Batch** (`BatchDraftDialog`): picks everyone in To pitch with an email and no draft (up to 25, all ticked by default), plus shared notes. It calls `draftWithAiAction` one person at a time, showing progress, with a Stop button. Failures are listed by name. Then "Review drafts".
- **Nothing is ever sent without the user.** Drafts wait for review.

## 5. Sending (`src/server/outreach/email.ts`, `send.ts`)

- **Resend** REST API (`POST https://api.resend.com/emails`), 15-second timeout, an `Idempotency-Key` per message so a retry can't send twice.
- **On when** `OUTREACH_FROM_EMAIL` is set (an address on a domain verified in Resend) and a key is available: `OUTREACH_RESEND_KEY`, or `AUTH_RESEND_KEY` (the sign-in key) when it's not set.
- **From:** `"<Band name>" <OUTREACH_FROM_EMAIL>` (the name is cleaned for the header). **Reply-To:** the band's profile contact email, which is required. **BCC:** the same address, so the band has a copy.
- `sendOutreachMessage(messageId, bandId, {scheduled})` checks, in order: the message exists and is a draft/failed (or scheduled, for the job); the conversation is still open (scheduled follow-ups to closed conversations are canceled); sending is set up; the contact has an email and isn't do-not-contact; there's a reply-to address; under 50 sends today (UTC). It then **claims** the message (status `sending`, so two runs can't both send it), sends it, and on success records it: status `sent`, `sentAt`, `sentVia: email`, `providerId`, the stage moves forward, `lastSentAt` and the next reminder are set. A failure saves the reason (`error`) and status `failed`. Problems map to `SEND_ERROR_COPY`.
- **Mark as sent** records a message sent by hand the same way (`sentVia: manual`), without the email checks.
- **Scheduling** (`scheduleMessageAction`) runs the same checks, then sets `scheduled` and `scheduledFor` (must be in the future, at most 60 days ahead).

## 6. Background jobs (`src/server/jobs/functions.ts`)

| Function | Trigger | What it does |
|----------|---------|--------------|
| `outreach-scheduled-sends` | cron `*/10 * * * *` | Finds scheduled messages that are due (up to 200) and sends an `outreach/message.send` event for each. |
| `outreach-send-message` | event `outreach/message.send` | `sendOutreachMessage(id, null, {scheduled: true})`, at most 5 at a time, 2 retries. Problems mark the message failed so it shows under "Didn't send". |

## 7. The guide chat

- A reusable side panel (`src/components/chat/GuidePanel.tsx`): **Ask the guide** in the page header opens it. From `lg` up it docks on the right (sticky, full height) and remembers open/closed (`localStorage`). On smaller screens it opens as a sheet.
- It has an earlier-chats picker and New chat, and reloads in place after each reply (`ChatPanel`'s `onTurnEnd`, so the page doesn't navigate). Threads are stored like the Band Manager's, with `section: direct_promo`. `loadGuideChatAction` loads the thread list and a thread's messages.
- **Persona** `direct_promo` (`src/server/ai/chat/personas.ts`, `DIRECT_GUIDE_SYSTEM_PROMPT`):
  - Teaches the outreach process: who to pitch for what goal, timing (weeks before a release, a week between nudges), what makes a good pitch, and when to stop.
  - Knows the page: tabs, buttons, dialogs, and what each stage means, so it can say exactly where to click.
  - Sees the profile, catalog, gigs, outreach summary, manager notes, and app pages.
  - Can't send email; it drafts for review.
- **Starter prompts:** get a single reviewed, set up a first campaign, who to pitch for a local show, write follow-ups for people who haven't replied.

## 8. Chat tools (`src/server/ai/tools/outreach.ts`)

| Tool | Kind | What it does |
|------|------|--------------|
| `search_contacts(query?, type?, genre?, location?, tag?, limit?)` | read | Contacts with type, outlet, location, genres, tags, has-email, do-not-contact, venue, notes (300 chars), and their campaigns and stages. Genre and tag match in any case. |
| `get_campaigns(includeArchived?)` | read | Campaigns with goal, link, dates, stage counts, drafts, scheduled, follow-ups due, and a link. |
| `get_campaign(campaign)` | read | One campaign (by name or id) with its brief and every person: stage, emails sent, last sent, follow-up date, notes, and the waiting email (400 chars). |
| `get_outreach_facts(campaign, contactId, kind?, notes?)` | read | The same facts as the AI pitch writer (minus the profile, already in context), for the model to write the email in the chat. |
| `add_contact(type, name, organization?, email?, website?, location?, genres?, tags?, notes?)` | write | Same checks as the contact form; a duplicate email returns the existing contact. |
| `create_campaign(name, goal, release?, gigId?, brief?, startDate?, endDate?)` | write | Release matched by title; same checks as the form. |
| `add_to_campaign(campaign, contactIds)` | write | Up to 200; people already in it are skipped. |
| `save_outreach_draft(campaign, contactId, kind, subject, body)` | write | Adds the person to the campaign if needed and saves the email as their draft (`aiDrafted`). Refused for do-not-contact. |

- Write tools show a confirmation card (contact, campaign, people count, or the email itself) and need a member. Once done, the card links to the contact, campaign, or conversation.
- **The Band Manager** also gets the `outreach` context slice plus `search_contacts` and `get_campaigns`, and is told to send the user to Direct Promotion for hands-on work.
- **Context slice `outreach`** (`renderOutreach`): contacts by type, active campaigns (up to 6) with stage counts and ids, drafts waiting, scheduled, failed, emails sent in the last 30 days, follow-ups due (up to 5), and whether sending is set up.
- `link_to_page` can open `direct`, `direct_contacts`, `direct_follow_ups`.

## 9. Code map

| Path | What |
|------|------|
| `config/outreach.ts` | Routes, tabs, goals, stages, message kinds, follow-up rules, email settings, limits, URL params, list sizes, import fields, type aliases, import limits, pitch settings, conversation UI sizes, context limits |
| `src/lib/outreach/outreach.ts` | Pure helpers: stage/goal info, `addDays`, `stageAfterSend`, `nextFollowUp`, `followUpState`, `splitList`, `buildMailto`, `newCampaignHref`, `pipelineNumbers` |
| `src/lib/outreach/contactImport.ts` | `detectContactMapping`, `resolveContactType`, `normalizeContactRows` |
| `src/lib/outreach/pitch.ts` | `OutreachMaterial`, `buildOutreachPrompt` |
| `src/server/outreach/` | `schema.ts` (forms), `queries.ts` (reads, chat context), `contacts.ts`, `campaigns.ts` (writes, `recordSent`), `pitch.ts` (facts + generation), `email.ts` (Resend), `send.ts` (send, schedule, due list), `setup.ts` (is sending on, is there a reply-to), `actions.ts` (server actions, incl. the Gigs hand-off) |
| `src/server/ai/tools/outreach.ts` | The eight chat tools |
| `src/components/outreach/` | Campaigns, campaign page and dialog, conversation dialog, draft editor, add-contacts and batch dialogs, contacts list, contact page and dialog, import, follow-ups, stage chip, setup notices |
| `src/components/chat/GuidePanel.tsx` | The side-panel guide chat |
| `src/app/(app)/promotion/direct/` | Layout and pages |

## 10. Config, copy, and environment

- `config/copy.ts`: `OUTREACH_COPY`, `CAMPAIGN_COPY`, `ADD_CONTACTS_COPY`, `BATCH_DRAFT_COPY`, `THREAD_COPY`, `DRAFT_COPY`, `LOG_REPLY_COPY`, `SEND_ERROR_COPY`, `OUTREACH_CONTACTS_COPY`, `OUTREACH_CONTACT_FORM_COPY`, `CONTACT_DETAIL_COPY`, `CONTACT_IMPORT_COPY`, `FOLLOW_UPS_COPY`, `GUIDE_COPY`; new `VALIDATION_COPY`, `PITCH_COPY`, `TOOL_CARD_COPY`, and `CHAT_COPY.loadFailed` keys.
- `config/ai.ts`: `AI_TASKS.outreach`, outreach context limits. `config/ai_prompts.ts`: the pitch system prompt, type guidance, write instructions, prompt labels, the guide prompt and starters, context labels, tool descriptions, field descriptions, and result text.
- `config/integrations.ts`: `JOB_EVENTS.outreachSendMessage`, `JOB_SCHEDULES.outreachScheduledSends`, outreach job limits.
- `config/ui_config.ts`: `GUIDE_PANEL`. `config/navigation.ts`: `BUILT_THROUGH_PHASE = 6`.
- **New environment variables** (`.env.example`): `OUTREACH_FROM_EMAIL`, `OUTREACH_RESEND_KEY` (optional; falls back to `AUTH_RESEND_KEY`).

## 11. Known gaps

- Not tested against a live database, the Anthropic API, or Resend. Needs the migration: `npm run db:migrate -- --name direct_promotion`.
- **Gmail sending (OAuth) isn't built**; Resend only (Future list).
- **Replies aren't detected**; the user logs them. No open or click tracking.
- No unsubscribe link or footer; do-not-contact is set by hand.
- Scheduled times are picked in the browser's time zone; the stored time is exact, but reminders are UTC days.
- Contacts can't be bulk-edited, tagged, or deleted from the list yet, and there's no CSV export.
- No contact enrichment (finding emails, outlets, or playlist sizes).

## 12. Tests

`tests/outreach.test.ts` (18 tests) covers:
- stage moves after a send, reminder dates and the follow-up cap, reminder urgency
- pipeline numbers and the stage summary
- list fields, mailto links, and the new-campaign link
- CSV column matching, contact types from free text, and row reading (skip reasons, duplicates, bad websites)
- the contact, campaign, draft, AI request, and follow-up date schemas
- the pitch prompt (type guidance, missing EPK/music, history, instructions)
- the From header
- the outreach context text
- tool registration, confirmation, the guide's tools (no send tool), role and input checks
- Direct Promotion page links

`tests/chat.test.ts` now uses Social (still unbuilt) for the "links only to built pages" check.
