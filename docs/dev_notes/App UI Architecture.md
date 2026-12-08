# App UI Architecture

> **Status:** Planned UI map from `Plans/1 - Initial Development Plan.md`. Update as screens are built. The AI guide chats are also given this map so they can direct users around the UI.

## 1. Shell

```
Desktop (≥ lg)                                   Mobile (< lg)
┌──────────┬──────────────────────────────┐      ┌──────────────────────────┐
│ Logo     │ Top bar: page title · band   │      │ Top bar: ☰ · title · 👤   │
│──────────│ switcher · theme · user menu │      ├──────────────────────────┤
│ Band     │──────────────────────────────│      │                          │
│ Profile  │                              │      │      Section content     │
│ Band Mgr │       Section content        │      │                          │
│ Music    │   (+ optional right-side     │      │  (guide chat = bottom    │
│ Gigs     │    guide chat panel)         │      │   sheet / full screen)   │
│ Direct   │                              │      │                          │
│ Social   │                              │      ├──────────────────────────┤
│ Costs &  │                              │      │ Tab bar: 4 primary + More│
│ Revenue  │                              │      └──────────────────────────┘
│──────────│                              │
│ Settings │                              │
│ Made by  │                              │
│ Night    │                              │
│ Delay    │                              │
└──────────┴──────────────────────────────┘
```

- The sidebar collapses to icons only. The active item is marked with the three-dot motif.
- Mobile tab bar, set in `config/navigation.ts`: Band Manager, Music, Gigs, Social, and **More** (Band Profile, Direct Promotion, Costs & Revenue, Settings).
- Band switcher (top bar): lists the user's bands plus "Create / join band". Switching re-scopes every section.

## 2. Routes & Screens

| Route | Screen | Sub-views |
|-------|--------|-----------|
| `/onboarding` | Create account, then create or join band, then quick profile | Shown on first sign-in only |
| `/profile` | Band Profile | Overview · Members · Media Library · EPK preview |
| `/epk/[slug]` | Public EPK | Public, no shell |
| `/manager` | Band Manager chat | Thread list (left/drawer) · Chat · Manager notes |
| `/music` | Music Manager | Catalog grid/list · `/music/[releaseId]` · `/music/track/[trackId]` stats · Import |
| `/gigs` | Gigs | Calendar · List (upcoming/past) · Booking pipeline · Venues · `/gigs/[gigId]` detail · `/gigs/venues/[venueId]` |
| `/promotion/direct` | Direct Promotion | Campaigns · Pipeline board · Contacts · Compose/Review drafts · Guide chat panel |
| `/promotion/social` | Social Media Promotion | Calendar · Generator · Approval queue · Analytics · Guide chat panel |
| `/finance` | Costs & Revenue | Dashboard · Ledger · Projections · Import |
| `/settings` | Settings | Account · Bands & Members · Appearance · Connections · AI · Notifications · Data |

## 3. Cross-Section Connections

| From | To | How |
|------|----|-----|
| Any AI chat | Any section | Deep-link buttons in AI messages (`navigate_to` tool) |
| Band Manager | Music / Gigs / Finance / Direct / Social | Tool calls create drafts. A result card links to the created item. |
| Band Profile → Media | Social Generator, Direct Compose | Media picker modal reads from the Media Library |
| Band Profile → EPK | Direct Promotion, Gigs (booking pitches) | The EPK link is inserted into pitches automatically |
| Music → Release | Direct (Campaign), Social (Generator), Finance (revenue per release) | "Promote this release" action on a release page |
| Gigs → Gig | Social (Generator), Direct (Campaign), Finance (per-gig P&L) | "Promote this gig" action. Gig transactions appear in the Ledger. |
| Gigs → Venues / booking contacts | Direct Promotion → Contacts | Shared contact records (type venue/booker/promoter) |
| Social Calendar | Gigs, Music | Gigs and release dates are shown as reference events |
| Settings → Connections | Music, Social, Direct | Empty states in those sections link to the connection they need |
| Finance → Projections | Band Manager | "Ask the manager about this scenario" sends the scenario into chat |
| Onboarding | Band Profile | Partial profile. A completeness meter on Profile prompts the user to finish. |

## 4. Shared UI Patterns
- **ChatPanel:** one component in three modes: full-page (Band Manager), side panel (desktop guides), and bottom sheet (mobile guides).
- **Confirmation cards:** shown for any AI write action or outbound action.
- **Empty states:** each includes a primary CTA and an "Ask the AI" shortcut.
- **Charts:** a common wrapper with time-range selector, compare toggle, and theme-aware colors (purple and green accents).
- **Calendar:** one component used by Gigs and the Social content calendar.
- **Kanban board:** one component used by the Gigs booking pipeline and Direct Promotion campaigns.
