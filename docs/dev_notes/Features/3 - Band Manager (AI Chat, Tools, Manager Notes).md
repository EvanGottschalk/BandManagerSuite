# 3 - Band Manager (AI Chat, Tools, Manager Notes)

**Phase:** 2 · **Built:** 2026-12-09 · **Status:** built; not yet tested against a live database or the Anthropic API.

The Band Manager is a full-page chat with an AI band manager that knows the band. Phase 2 also builds the shared AI pieces every later chat uses: the streaming chat engine, the tool registry, the context builder, the token budget, and the `ChatPanel` component.

## 1. What the user sees

- **`/manager`**: a new conversation. An empty chat shows starter prompts (`BAND_MANAGER_STARTER_PROMPTS` in `config/ai_prompts.ts`). Sending the first message creates a thread and moves to `/manager/<threadId>`.
- **Thread list** (left column on desktop, "Chats" sheet on smaller screens): the band's conversations, most recently active first, with "New chat" and a two-step delete. Threads are **shared by everyone in the band**. Titles come from the first message.
- **Chat:** answers stream in as Markdown. While the AI thinks or runs a tool, the three-dot loader shows. **Stop** ends a reply early (the partial text is kept). If a reply fails, a **Try again** button resends the turn. A message that never got a reply (e.g. after a refresh) shows "This message didn't get a reply" with Try again.
- **Tool cards** inside replies:
  - Lookups (`get_profile_gaps`, `list_media`) show as small chips.
  - `link_to_page` shows a button to that page.
  - `save_manager_note` shows a confirmation card with the note's type and text, plus **Confirm** / **Not now**. If the AI proposes several notes at once, each needs a decision; the turn continues once all are decided. Sending a new message instead marks pending actions as skipped.
- **Manager notes** (right column from xl, "Notes" sheet otherwise): goals, decisions, commitments, and insights the AI keeps in mind in every conversation. Members can add, edit, and remove them. Max 100 per band.
- **AI usage meter** under the thread list: this month's share of the band's AI allowance, with "running low" (80%) and "used up" messages.
- **Roles:** viewers can read conversations and notes but can't chat, confirm actions, or edit notes. Members and owners can do everything here.

## 2. How a chat turn works

The client posts to `POST /api/ai/chat` (`src/app/api/ai/chat/route.ts`) with `{ bandId, section, threadId, input }`, where `input` is one of:
- `{ type: 'message', text }`: a new user message.
- `{ type: 'confirm', decisions: { [toolUseId]: boolean } }`: answers to waiting write tools.
- `{ type: 'retry' }`: re-run when the last stored message is still waiting for a reply.

The route checks the session (401) and that the user is a member or owner of the band (403), validates the body (400), then streams **newline-delimited JSON events** from `runChat()` (`src/server/ai/chat/run.ts`):

| Event | Meaning |
|-------|---------|
| `text` | A piece of the reply |
| `tool_start` | The model started a tool call |
| `tool_input` | A complete tool call (`pending` if it needs confirmation, else `running`) |
| `tool_result` | A tool finished: `ok`, `error`, `declined`, or `skipped` |
| `error` | User-facing message; `retryable`; `restoreText` after a refusal |
| `thread` | Sent last for a new thread, so the client only navigates to threads that exist |
| `done` | The turn finished normally |

`runChat()`:
1. Checks the monthly budget, then loads the thread (or creates one for a first message).
2. Stores the input: the user message (plus "skipped" results for any waiting tools), or the tool results after confirmation (approved write tools run now; declined ones get a "declined" result).
3. Builds the request: system = the persona prompt (cached) + the band context; tools from the persona; messages from the stored history.
4. Loops up to `AI_CHAT_LIMITS.maxToolRounds` (8): stream a response, record usage, store it, then
   - **no tool calls:** done;
   - **any write tool:** stop and wait for the user (nothing in that round runs until they decide);
   - **only read/ui tools:** run them, store the results, and continue. The last allowed round sets `tool_choice: none` so the model must answer in text.
5. **Refusal:** everything stored in this turn is deleted (and the thread, if this turn created it), and the user's text is put back in the composer.
6. **`max_tokens`:** the text so far is kept; any cut-off tool call is dropped and never run.
7. **Stop / closed tab:** the request is aborted; any text already streamed is stored.

The client (`useChatStream`) shows a **live copy** of the turn while it streams, then refreshes the page. The page passes `lastRowId` (the id of the newest stored message); once it changes, the stored version replaces the live copy (`src/lib/ai/liveTurn.ts`).

## 3. Storage

- `ChatThread` (band, section, title, creator) and `ChatMessage` (role + `content` JSON). Content is the Anthropic content blocks we sent or received: `text`, `tool_use`, and `tool_result` (whose content is JSON `{ status, data }`, which the UI reads back for its cards).
- **Thinking blocks are not stored.** The band context in the system prompt changes between turns (profile edits, new notes, the date), and a replayed thinking block is only valid with the exact prefix that produced it. Dropping them keeps every request valid; the model answers without its earlier reasoning.
- History sent to the API (`toApiMessages`) merges consecutive same-role messages and, past `AI_CHAT_LIMITS.historyMaxChars` (~50k tokens), drops the oldest turns, always starting on a plain user message so no tool result is orphaned.
- `ManagerNote` (kind, text, creator) and `AiUsage` (one row per API response: task, model, input/output/cache tokens).

## 4. Context and tools

**Context** (`src/server/ai/chat/context.ts`), as the second system block: today's date; the full profile (bios, influences, goals, contact email, links, EPK status, completeness and missing items) and lineup; media counts per kind (and how many are in the press kit); the 40 most recent manager notes; the pages the AI may link to; and the sections that are "coming soon" (so it doesn't pretend to have gig, music, or money data). Personas choose slices: `profile`, `media`, `catalog` (Phase 3: catalog counts, recent releases, 12-month totals, top tracks), `gigs` (Phase 5: upcoming gigs with ids, pipeline counts, recent turnout, gigs needing an update, venue count), `finance` (Phase 4: ledger totals, biggest costs, saved scenarios, category ids), `outreach` (Phase 6: contacts by type, active campaigns with stage counts, drafts/scheduled/failed, emails sent in 30 days, follow-ups due, whether sending is set up), `social` (Phase 7: connected accounts and which need reconnecting, latest followers with the 30-day change, post drafts/scheduled/failed, posts in 30 days, the next 5 planned posts, average engagement per platform), `notes`, `app`. A new chat can open with a pre-filled message (`/manager?prompt=`). Since Phase 8:
- **Writing voice:** the profile block includes the band's writing voice from Settings → AI (tone plus style notes) when one is set. Every persona and AI writer follows it.
- **Allowance:** the monthly allowance is the band's own setting there (owners can lower it), else the default in `config/ai.ts`.
- **Low-allowance notice:** owners get a `budget_low` notification once a month when usage passes 80%.
- **Settings links:** `link_to_page` can link to every Settings tab, e.g. `settings_ai`.

**Personas** (`src/server/ai/chat/personas.ts`): `band_manager` (this page); since Phase 6, `direct_promo`, the Direct Promotion guide in a side panel (see `Features/7 - Direct Promotion …`); and since Phase 7, `social_promo`, the Social Media guide (see `Features/8 - Social Media Promotion …`). All use the same engine, storage, and tool cards. The side panel reloads its own messages after each reply (`onTurnEnd` on `ChatPanel` / `useChatStream`) instead of navigating.

**Tools** (`src/server/ai/tools/`):

| Tool | Kind | Does |
|------|------|------|
| `get_profile_gaps` | read | Completeness percent, missing and done items |
| `list_media` | read | Up to 50 ready files (optional kind filter): name, kind, size, caption, tags, in press kit, upload date |
| `save_manager_note` | write | Saves a note after the user confirms (member+; respects the 100-note cap) |
| `link_to_page` | ui | Shows a button to a built page or a Band Profile / Music Manager tab |
| `list_catalog` | read | Releases with tracks (Phase 3; see `Features/4 - Music Manager (Catalog, Stats, CSV Import, Spotify).md`) |
| `get_track_stats` | read | One track's totals, by platform and month (Phase 3) |
| `compare_tracks` | read | 2–8 tracks on one metric, month by month (Phase 3) |
| `get_financial_summary` | read | Ledger totals, by month, category, and release, and the largest entries (Phase 4; see `Features/5 - Costs & Revenue (Ledger, Overview, Projections).md`) |
| `run_projection` | read | Runs the Projections model from the defaults or a saved scenario with changes (Phase 4) |
| `add_transaction` | write | Adds a ledger entry after the user confirms (Phase 4); can link it to a gig (Phase 5) |
| `get_gigs` | read | Upcoming, past, or all gigs with schedule, deal, turnout, and net (Phase 5; see `Features/6 - Gigs (Shows, Calendar, Pipeline, Venues, Booking Pitches).md`) |
| `get_gig_performance` | read | How played shows went: frequency, attendance, sell-through, money, top venues (Phase 5) |
| `draft_booking_pitch` | read | Gathers the facts for a booking pitch to a venue (stats, live draw at similar venues, EPK link); the AI writes the email (Phase 5) |
| `create_gig` | write | Adds a gig (finding or creating the venue by name) after the user confirms; the card links to it (Phase 5) |
| `search_contacts` | read | Contacts by text, type, genre, location, or tag, with their campaigns and stages (Phase 6; see `Features/7 - Direct Promotion (Contacts, Campaigns, AI Pitches, Sending, Guide).md`) |
| `get_campaigns` | read | Outreach campaigns with stage counts, drafts, and follow-ups due (Phase 6) |
| `get_social_stats` | read | Followers per platform and how posts did over a period: posts, measured posts, average engagement, formats (Phase 7; see `Features/8 - Social Media Promotion (Posts, Generator, Calendar, Publishing, Analytics, Guide).md`) |

The Direct Promotion guide also has `get_campaign`, `get_outreach_facts`, `add_contact`, `create_campaign`, `add_to_campaign`, and `save_outreach_draft` (Phase 6). No tool sends email.

The Social Media guide has `get_social_posts`, `get_social_stats`, `get_post_facts`, `list_media`, `list_catalog`, `get_gigs`, `save_social_posts` (saves drafts after the user confirms), and `link_to_page` (Phase 7). No tool publishes or schedules a post.

Each tool's input is a zod schema, sent to the API as JSON Schema and validated again before the handler runs. Tool descriptions the model reads are in `config/ai_prompts.ts` (`TOOL_DESCRIPTIONS`, `TOOL_FIELD_DESCRIPTIONS`, `TOOL_RESULT_TEXT`). Later phases add tools to the registry and list them in the persona.

## 5. Model settings and cost controls

- `claude-opus-5-5`, effort `high`, `max_tokens` 32000 for chat (`AI_TASKS.chat`); the server-side refusal fallback is on. Thinking is adaptive (the default on this model) and not displayed.
- **Prompt caching:** an explicit breakpoint after the static persona prompt, plus automatic caching of the conversation tail.
- **Budget:** `AI_MONTHLY_TOKEN_BUDGET_PER_BAND` (5,000,000) per calendar month (UTC). Budget tokens = uncached input + cache writes + output + 0.1 × cache reads. The chat and the bio writer refuse when it's used up. All values in `config/ai.ts`.
- `maxDuration` for the chat route is 300 s (Vercel). Next.js needs this as a literal in the route file; `AI_CHAT_MAX_DURATION_SECONDS` in config mirrors it.

## 6. Files

- Config: `config/ai.ts`, `config/ai_prompts.ts` (persona, starters, context labels, tool text), `config/copy.ts` (`CHAT_COPY`, `TOOL_CARD_COPY`, `MANAGER_COPY`, `NOTES_COPY`, `AI_USAGE_COPY`), `config/ui_config.ts` (`CHAT_UI`, `FULL_HEIGHT_PAGE_CLASSES`), `config/navigation.ts` (`BUILT_THROUGH_PHASE`).
- Server: `src/server/ai/usage.ts`, `src/server/ai/tools/*`, `src/server/ai/chat/*`, `src/server/notes/*`, `src/app/api/ai/chat/route.ts`.
- Shared: `src/lib/ai/chat.ts` (types, NDJSON parser), `src/lib/ai/liveTurn.ts`, `src/lib/ai/pages.ts`.
- UI: `src/components/chat/*` (ChatPanel, ToolCard, Markdown, useChatStream, GuidePanel), `src/components/manager/*` (ManagerWorkspace, ThreadList, NotesPanel, UsageMeter), `src/app/(app)/manager/page.tsx`, `src/app/(app)/manager/[threadId]/page.tsx`.
- Tests: `tests/chat.test.ts` (history, live turn, budget, tools, context, request validation).

## 7. Known gaps

- No AI-generated thread titles, rename, or search.
- Two people chatting in the same thread at the same moment could interleave turns (no per-thread lock).
- The notes panel and thread list update after a reply via page refresh, not live for other band members.
- Per-user rate limits are Phase 9. The budget is per band only.
- Not yet run against a real database or the Anthropic API (see the plan's open items).
