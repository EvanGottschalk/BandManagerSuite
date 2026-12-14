# 5 - Costs & Revenue (Ledger, Overview, Projections)

**Phase:** 4 · **Built:** 2026-12-10 · **Plan:** `Plans/1 - Initial Development Plan.md` §8 Phase 4

What the band spends and earns, where it goes, and where it could go next. The Band Manager reads it, runs "what if" projections, and can log entries.

---

## 1. What the user sees

Route `/finance`, with four tabs (`FINANCE_TABS` in `config/finance.ts`):

| Tab | Route | What it does |
|-----|-------|--------------|
| Overview | `/finance?range=` | Period (3, 6, 12, 24 months, all time). Tiles: revenue, expenses, net, biggest cost. Revenue vs. expenses by month (side-by-side bars), running total (line with a zero mark), where the money goes / comes from (by category), revenue by release, and revenue by gig (top 10; Phase 5). |
| Ledger | `/finance/ledger` | Filters in the URL: kind, category (once a kind is picked), release, gig (Phase 5), period, search (description, payee, notes). Entries linked to a gig link to it. Totals for everything matching. 50 entries per page. Table from `md` up, a list on phones. Add/edit in a dialog, two-step delete. |
| Projections | `/finance/projections` | Sliders grouped as Fans, Streaming, Live, Merch, Other costs. Live tiles (break-even, net after N months, monthly net at the end, listeners at the end), running-total chart (with up to 4 saved scenarios to compare), revenue-by-source chart, and a month-by-month table. Save / save as new / delete scenarios, "Use my numbers", "Reset to defaults", "Ask the Band Manager about this". |
| Import | `/finance/import` | The Music import wizard limited to reports with earnings (DistroKid, Bandcamp, any CSV), with "Earnings as revenue" ticked; plus past imports with Undo. |

**Roles:** viewers see everything and can play with Projections, but can't save; members and owners can edit, import, and save scenarios.

## 2. Data

| Model | Notes |
|-------|-------|
| `Transaction` | `kind` (expense/revenue), `category` (config id), `date` (day), `amount` + `currency`, `rate` (base units per 1 unit of `currency`), `baseAmount` (what totals add up), `description`, `payee`, `notes`, `releaseId` (SetNull), `gigId` (SetNull; Phase 5, see `Features/6`), `source` (manual/import/ai), `importId` → `StatImport` (SetNull), `externalKey` (unique per band; set on imported entries). |
| `Projection` | A saved scenario: `name`, `assumptions` (JSON, read back through `sanitizeAssumptions`). |
| `StatImport` | Gains `transactionsImported`. Undo deletes the import's song numbers and ledger entries. |

**Categories** (`TRANSACTION_CATEGORIES`): expenses (recording, mixing & mastering, distribution & fees, artwork/photos/video, merch stock, ads & promotion, PR & pitching, travel & lodging, gear, rehearsal, software, crew & session players, other) and revenue (streaming, downloads & physical, merch, gigs, licensing & sync, publishing, fan support, grants, other). Ids are stored, so labels can change freely.

## 3. Currencies

- Base currency: `BASE_CURRENCY` (= `DEFAULT_CURRENCY`, USD). Every total and chart uses `baseAmount`.
- An entry in another currency gets a rate: the user's own, or the Frankfurter reference rate for its date (`src/server/finance/rates.ts`, `GET https://api.frankfurter.dev/v2/rate/{from}/{to}?date=`; no key; responses cached for 30 days). The form's "Look up" button fills it in first so the user sees it.
- Imported report entries use the rate on the month's last day (or today, for the current month). Entries whose rate can't be found are left out and counted in the import check.
- A per-band base currency is a Phase 8 setting.

## 4. Royalty and sales imports

`importStatsAction` (`src/server/music/import.ts`) now takes `targets: { stats, ledger }`:

- **Ledger:** every report row with earnings counts, whether or not its song is in the catalog. `royaltyDrafts` (`src/lib/finance/royalties.ts`) groups them into one revenue entry per **month × store × release × category × currency**. Category is "Downloads & physical sales" for rows counted as sales (iTunes, Bandcamp), otherwise "Streaming". A matched song links the entry to its release.
- Each entry's `externalKey` is `import|source|month|store|release|category|currency`, so importing the same report again updates the entry (amount, rate, description, import) instead of adding another.
- The check step reports entries and their total; the done screen links to the Ledger.
- **Undo** removes the entries an import still owns.
- Both Import tabs show the same history (rows of song numbers and revenue entries per import).

## 5. Overview math (`src/lib/finance/summary.ts`)

- `rangeMonths`: the period's months; "all time" starts at the first entry (capped at 60 months).
- `summarizeMoney`: per month revenue, expense, net, and running total (each month rounded first, so months and totals agree); by category per kind; revenue by release; entry count.
- `monthlyAverage`: used by "Use my numbers".

## 6. Projections (`src/lib/finance/projection.ts`)

Each month (starting next month):

```
listeners  = last month × (1 + organic growth %) + ad spend ÷ ad cost per listener
streaming  = listeners × streams per listener × payout per stream
attendance = gigs × capacity × tickets sold %
tickets    = attendance × ticket price × your share %
merch      = attendance × fans who buy % × average order      (cost: merch × merch cost %)
costs      = ad spend + gigs × cost per gig + merch cost + fixed costs (+ one-time costs in month 1)
```

- **Break-even** = first month the running total is ≥ 0; **first profitable month** = first month with net > 0.
- Inputs, ranges, steps, defaults, and groups: `PROJECTION_GROUPS` in `config/finance.ts`. `sanitizeAssumptions` fills gaps with defaults and clamps to ranges (saved JSON, AI input).
- **Use my numbers** (`src/server/finance/baseline.ts`, last 6 full months): fixed costs = average monthly expenses excluding ads, travel, merch stock, and crew (modeled separately); ad spend = average "Ads & promotion"; listeners = average monthly streams ÷ streams per listener; payout = revenue ÷ streams over report rows that have both (needs ≥ 1,000 streams; Bandcamp excluded). Since Phase 5, played gigs also fill gigs per month, capacity, sell-through, ticket price, and cost per gig, and gig-linked expenses are left out of fixed costs. The notice lists what was filled.
- **Ask the Band Manager** builds a prompt with every assumption and the results and opens `/manager?prompt=…` (a new chat with the box pre-filled).
- The math runs in the browser on every change; saved scenarios are recomputed the same way for comparison.

## 7. Band Manager integration

- Context slice `finance`: entry count and first date, last-12-month revenue/expenses/net, top 3 expense categories, saved scenario names, and the category ids (so `add_transaction` can pick one).
- Tools (`src/server/ai/tools/finance.ts`):
  - `get_financial_summary(months?)` (read): totals, by month, by category, revenue by release, 10 largest entries.
  - `run_projection(scenario?, changes?)` (read): starts from the defaults or a saved scenario, applies changes, returns assumptions, results, and milestones every 6 months.
  - `add_transaction(kind, category, amount, currency?, date, description, payee?, release?, gigId?)` (write): shown as a confirmation card (amount, kind, category, date); saved with source `ai` and converted like any entry.
- The prompt tells the AI the ledger may be incomplete, to offer `add_transaction` when money comes up, and to use `run_projection` for what-ifs.
- `link_to_page` can open `finance`, `finance_ledger`, `finance_projections`, `finance_import`.

## 8. Charts

Reuses `src/components/music/charts/Charts.tsx`. Revenue is always chart slot 3 (`chart3`), expenses slot 2, net/the edited scenario slot 1; compared scenarios take the next slots; the revenue mix uses slots 4–6 (consecutive, so neighbors stay color-blind distinct). Every chart has a table view; ranked bars carry labels.

## 9. Config

- `config/finance.ts`: tabs, kinds, categories, ads category, import category mapping, finance import presets, base currency, currencies, exchange-rate API, limits, page size, URL params, ranges, chart slots/sizes, Projections fields/groups/limits/baseline rules/table months.
- `config/copy.ts`: `FINANCE_COPY`, `LEDGER_COPY`, `PROJECTION_COPY`, `FINANCE_IMPORT_COPY`; new `IMPORT_COPY` target text; new `VALIDATION_COPY` keys; `TOOL_CARD_COPY` for the three tools.
- `config/ai.ts`: `MANAGER_PROMPT_PARAM`, finance context limits. `config/ai_prompts.ts`: prompt lines, tool descriptions, field descriptions, result text, context labels.
- No new environment variables.

## 10. Known gaps

- Not tested against a live database, and the exchange-rate lookup hasn't run from the server (the endpoint was checked by hand).
- One base currency for the whole app until Phase 8.
- No general bank-statement import, recurring entries, receipts, budgets, or CSV export.
- Editing an imported entry is allowed, but importing the same report again overwrites it.
- Music → Stats revenue still adds up only USD rows (song stats aren't converted); the Ledger is where money is converted.

## 11. Tests

`tests/finance.test.ts`: projection math (growth, ads, payouts, gigs, merch, break-even), assumption sanitizing and default ranges, month arithmetic, money summary (months, categories, releases, running total, averages, ranges), royalty grouping and keys, rate dates, ledger form parsing and validation, import/ledger wording, tool registration and input validation, finance page links, and the finance context text.
