# 6 - Gigs (Shows, Calendar, Pipeline, Venues, Booking Pitches)

**Phase:** 5 · **Built:** 2026-12-12 · **Plan:** `Plans/1 - Initial Development Plan.md` §8 Phase 5

Every show, from the first inquiry to the night it's played: where, when, the deal, how many came, and what it made. Venues and their booking contacts sit alongside. The AI writes booking pitches, and the Band Manager can read and add gigs.

---

## 1. What the user sees

Route `/gigs`, with four tabs (`GIGS_TABS` in `config/gigs.ts`). The header and tabs come from `src/app/(app)/gigs/layout.tsx`.

| Tab | Route | What it does |
|-----|-------|--------------|
| Shows | `/gigs?when=&status=` | **Upcoming** (default) or **Past**, plus a status filter. Gigs are grouped by month. Each row shows a date block, name, venue and place, status chip, turnout (sold / capacity · %), and net from the ledger. Past view adds tiles (played, average attendance, average sell-through, net) for the last 12 months and shows up to 200 gigs. Past gigs still marked inquiry, hold or confirmed get a "Needs an update" badge; a notice counts them and links to them. "Add gig" opens the gig dialog. |
| Calendar | `/gigs/calendar?month=YYYY-MM` | Month grid (from `sm` up) with previous/next/today. Each gig is a colored dot (by status) plus its name, up to 3 per day with "+N more". Cancelled gigs are struck through. An "add on this day" button fills in the date. On phones it becomes a list of the days that have gigs. There's a status legend. |
| Pipeline | `/gigs/pipeline` | Kanban with one column per status. Cards show the date, name, place, and deal summary. Drag a card to change its status, or use the move menu on each card (keyboard, touch). Moves show at once (optimistic) and roll back on error. Played and Cancelled show the 8 most recent. Viewers can't move cards. |
| Venues | `/gigs/venues` | Search by name or city. Table from `md` up (name, place, capacity, shows, last played, next show), a list on phones. "Add venue" opens a dialog, then goes to the new venue. |

**Venue page** (`/gigs/venues/[venueId]`) shows:
- Details: place, capacity, address, website, notes.
- Actions: Add gig here, Draft pitch, Edit, Delete (two-step; the venue's gigs stay, without a venue).
- Tiles: shows played, average attendance, best turnout, net.
- Booking contacts: add, edit, or delete. Each has email/phone links.
- All the band's shows here.

**Gig page** (`/gigs/[gigId]`) shows:
- **Header:** name, long date, a link to the venue, and a status menu (a chip for viewers).
- **Notices:** past and still open → "Mark as played"; played without tickets sold → "Add the numbers".
- **Actions:**
  - Edit.
  - Draft pitch (only when the gig has a venue and is still open).
  - Start a press campaign (upcoming, not cancelled) → Direct Promotion's new-campaign dialog, linked to this gig (Phase 6).
  - Plan promotion (upcoming, not cancelled) → opens the Band Manager with a prompt that describes the gig.
  - Delete (two-step; its ledger entries stay, unlinked).
- **Schedule:** load-in, doors, set time, set length.
- **Deal:** type, billing, fee or band share, ticket price, capacity, tickets sold, sell-through, expected payout, payout at capacity.
- **Money:** income, costs, and net tiles plus the linked ledger entries (edit each one). "Add income" / "Add cost" open the ledger form with the gig, date, currency, and a default category (Gigs / Travel & lodging) filled in. "See in ledger" opens the ledger filtered to the gig.
- **Booking contact** (email / call), and **notes**.

**Gig form** (dialog) sections:
- **Basics:** title (optional, defaults to the venue name), date, status, billing, venue (pick one, or "New venue…" to type a name and city), booking contact (filtered to the chosen venue).
- **Schedule:** load-in, doors, set time, set length.
- **Deal:** type; fee for a guarantee; band % for door and ticket splits; ticket price, currency, capacity (defaults to the venue's).
- **After the show:** tickets sold, notes.

Creating a gig opens its page.

**Roles:** viewers see everything; members and owners can add, edit, move, delete, and draft pitches.

## 2. Statuses, billing, deals (`config/gigs.ts`)

- **Statuses** (pipeline order): Inquiry → Hold → Confirmed → Played, or Cancelled. Inquiry, Hold and Confirmed are "open". Each has a label, hint, and chip tone.
- **Upcoming** = date on or after today (UTC). The stored date is the venue's local day.
- **Billing:** Headline, Support, Co-bill.
- **Deal types:** Guarantee (fee), Door split (% of the door), Ticket split (% of ticket sales), Free / no pay. The form keeps only the fields the deal type uses.
- `estimatePayout`:

  | Deal type | Expected | At capacity |
  |-----------|----------|-------------|
  | Guarantee | the fee | — |
  | Splits | tickets sold × price × % | capacity × price × % |
  | Free | 0 | — |

## 3. Data (`prisma/schema.prisma`)

| Model | Notes |
|-------|-------|
| `Venue` | `name`, `city`, `region`, `country`, `capacity`, `address`, `website`, `notes`. Has contacts and gigs. |
| `Contact` | Shared with Direct Promotion (Phase 6). `type` (`ContactType`: press, reviewer, radio, playlist, blog, venue, booker, promoter, label, other), `name`, `organization`, `email`, `phone`, `website`, `notes`, `tags[]`, `venueId` (SetNull); Phase 6 adds `genres[]`, `location`, `optedOut`. The venue form offers only the booking types (booker, promoter, venue staff); every contact, venue ones included, is in Direct Promotion → Contacts. |
| `Gig` | `title?`, `date` (day), `status`, `billing`, `venueId?` (SetNull), `bookingContactId?` (SetNull), `loadIn`/`doors`/`setTime` ("HH:MM", venue-local), `setLengthMin`, `dealType`, `fee`, `dealPercent`, `ticketPrice`, `currency`, `capacity?` (overrides the venue's), `ticketsSold`, `notes`, `createdById`. |
| `Transaction` | Gains `gigId?` → `Gig` (SetNull). |

**Money comes from the ledger only.** A gig has no merch or payout field. Merch sales, the fee actually paid, travel, and so on are ledger entries linked to the gig (`moneyByGig`). This keeps one source of truth and lets Costs & Revenue show per-gig P&L.

Limits: `GIG_LIMITS`, `VENUE_LIMITS`, `CONTACT_LIMITS` (3,000 gigs, 1,000 venues, 5,000 contacts per band).

## 4. Booking pitches

- **Page:** "Draft pitch" (venue or gig page) opens `PitchDialog`. The user picks a contact and adds notes, then generates. `draftBookingPitchAction` checks the AI budget, then:
  - `loadPitchMaterial` gathers the facts:
    - the band's profile context
    - the contact email and the EPK link (if published)
    - profile links
    - the venue, gig, and contact
    - streams and top tracks for the last 12 months, and the latest release
    - live performance for the last 12 months
    - **past draw at similar venues** (`similarDraw`: same venue, same city, or a room within 0.5×–2× the capacity, with tickets sold; newest 8)
  - `buildPitchPrompt` turns them into the prompt.
  - Claude (`AI_TASKS.pitch`, `BOOKING_PITCH_SYSTEM_PROMPT`) writes the email, starting with a `Subject:` line.
  - `parsePitch` splits the reply into subject and body.
  - Usage is recorded as task `pitch`.
- The subject and body are editable. They can be copied, opened in the mail app (`mailto:` with the contact's email), or regenerated. A notice suggests publishing the EPK when it isn't.
- **Save to Direct Promotion** (Phase 6, needs a contact picked): `saveBookingPitchAction` saves the edited pitch as a draft in a "Booking: …" campaign (the gig's campaign if it has one, else one for the venue, created when needed), then opens that conversation in Direct Promotion, where it can be sent, scheduled, and followed up. See `Features/7 - Direct Promotion …`.

## 5. Costs & Revenue integration

- The ledger form has a **Gig** select (gigs from the last ~400 days and upcoming, plus the entry's own gig).
- The ledger has a **gig filter** (`?gig=`). Entries linked to a gig show a link to it under the description.
- The Overview's **Revenue by gig** chart shows the top 10 gigs by revenue in the period (`summary.byGig`).
- **Projections → "Use my numbers"** uses played gigs from the last 6 full months for: gigs per month, capacity, sell-through, ticket price (base-currency gigs only), and cost per gig (average gig-linked expenses). Fixed costs now leave out gig-linked expenses.
- Saving a ledger entry revalidates the Gigs pages, and saving a gig revalidates Costs & Revenue.

## 6. Band Manager integration

- **Context slice `gigs`:**
  - total gigs and venues
  - the next 5 upcoming gigs (with ids)
  - pipeline counts by open status
  - played count, average attendance, and sell-through for the last 12 months
  - past gigs that need an update
- **Tools** (`src/server/ai/tools/gigs.ts`):
  - `get_gigs(when?, status?, limit?)` (read): upcoming, past, or all, with schedule, deal, turnout, net, and contact.
  - `get_gig_performance(months?)` (read): `summarizePerformance` plus a row per played show.
  - `create_gig(date, venue?, city?, title?, status?, billing?, doors?, setTime?, setLengthMin?, dealType?, fee?, dealPercent?, ticketPrice?, currency?, capacity?, notes?)` (write): shown as a confirmation card. Finds the venue by name (case-insensitive) or creates it. Once saved, the card links to the gig.
  - `draft_booking_pitch(venue, gigId?, contact?, notes?)` (read): returns the same pitch facts as the page (minus the profile, which is already in context). The model writes the pitch in the chat.
  - `add_transaction` gains `gigId`.
- The prompt tells the Band Manager about the gigs summary and when to use each tool.
- `link_to_page` can open `gigs`, `gigs_calendar`, `gigs_pipeline`, `gigs_venues`.

## 7. Shared UI (reused by later phases)

- `src/components/ui/MonthCalendar.tsx`: generic month grid and phone agenda. Takes `CalendarEvent`s (date, label, detail, href, dot class, muted). Grid helpers are in `src/lib/calendar.ts` (`parseMonth`, `monthGrid`). Social's content calendar (Phase 7) will use it.
- `src/components/ui/KanbanBoard.tsx`: generic board with drag-and-drop and a move menu on each card. Direct Promotion campaigns (Phase 6) use it with `scroll` (fixed-width columns that scroll sideways at every size).
- `src/components/ui/ToneChip.tsx` (Phase 6): the status chip styles, now shared by `GigStatusChip` and Direct Promotion's `StageChip`.

## 8. Code map

| Path | What |
|------|------|
| `config/gigs.ts` | Routes, tabs, statuses, billing, deal types, defaults, limits, URL params, calendar/pipeline settings, ledger defaults, pitch settings, baseline rule |
| `config/contacts.ts` | Contact types, booking types, mailto/tel prefixes, limits |
| `src/lib/gigs/gigs.ts` | Pure helpers: names, upcoming, sell-through, payout, money per gig, performance summary, similar draw |
| `src/lib/gigs/pitch.ts` | `PitchMaterial`, `buildPitchPrompt`, `parsePitch` |
| `src/server/gigs/` | `schema.ts` (forms), `queries.ts` (reads, `GigView`), `gigs.ts` (writes), `pitch.ts` (facts + generation), `actions.ts` (server actions) |
| `src/components/gigs/` | Shows, calendar, pipeline, venues, venue and gig pages, forms, dialogs, status chip, pitch dialog |
| `src/app/(app)/gigs/` | Layout and pages |

## 9. Config and copy

- `config/copy.ts`:
  - `GIGS_COPY`, `GIG_COPY`, `VENUE_COPY`, `CONTACT_COPY`, `CALENDAR_COPY`, `PIPELINE_COPY`, `PITCH_COPY`
  - new `LEDGER_COPY` gig keys and `FINANCE_COPY.revenueByGigEmpty`
  - `VALIDATION_COPY` keys
  - `TOOL_CARD_COPY` for the gig tools
- `config/ai.ts`: `AI_TASKS.pitch`, gig context limits.
- `config/ai_prompts.ts`:
  - `BOOKING_PITCH_SYSTEM_PROMPT`, `PITCH_INSTRUCTIONS`, `PITCH_PROMPT_LABELS`
  - gig context labels
  - tool descriptions, field descriptions, and result text
- `config/finance.ts`: `LEDGER_PARAMS.gig`, `FINANCE_CHART.topGigs`.
- `config/navigation.ts`: `BUILT_THROUGH_PHASE = 5`.
- No new environment variables.

## 10. Known gaps

- Not tested against a live database or the Anthropic API. Needs the migration: `npm run db:migrate -- --name gigs`.
- "Promote this gig" goes to the Band Manager until the Social post generator exists (Phase 7).
- Pitches are sent and tracked in Direct Promotion (Phase 6) once saved there; the pitch dialog itself doesn't send.
- Times are plain venue-local text; there are no time zones, so there's no calendar export (ICS) or reminders yet.
- No multi-band bills (other acts on the bill), setlists, advancing checklists, or ticketing-platform imports.
- Ticket prices in another currency are left out of "Use my numbers" ticket price.

## 11. Tests

`tests/gigs.test.ts` (17 tests) covers:
- names, upcoming, sell-through, payout for each deal type, money per gig
- performance summary and similar draw
- calendar month parsing and grid
- the gig form (deal fields, new venue inline, bad days/times/numbers), plus venue and contact forms
- pitch prompt and reply parsing
- the gigs context text
- tool registration, confirmation, role, and input checks
- gigs page links

`tests/finance.test.ts` now also checks revenue by gig and the ledger form's gig field.
