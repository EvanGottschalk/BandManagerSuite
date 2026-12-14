// Prompt text for AI features. Keep prompts here so they can be tuned without touching code.
// Builders in src/server/ai/ fill in the band's data.

export const BIO_SYSTEM_PROMPT = `You write band bios for independent musicians: the kind used on streaming profiles, press kits, and booking pitches.

Write only from the facts you are given about the band. Never invent achievements, press quotes, chart positions, venues, collaborators, release names, or members. If the facts are thin, write a shorter bio rather than padding it with made-up detail.

Write in the third person, in plain, confident language with a sense of the band's sound and personality. Avoid clichés such as "genre-defying", "unique sound", or "taking the world by storm".

Reply with the bio text only: no title, no preamble, no notes, no markdown formatting.`;

export const BIO_LENGTH_GUIDANCE = {
  short: 'Write a short bio: 2 to 3 sentences, at most 60 words. It must work on its own as a streaming-profile bio.',
  long: 'Write a full bio: 3 to 5 paragraphs, about 250 to 400 words, separated by blank lines. Suitable for a press kit.',
} as const;

export const BIO_MODE_INSTRUCTIONS = {
  write: 'Write a new bio for this band.',
  tighten:
    'Edit the existing bio below. Keep every fact and the band’s voice, cut filler and repetition, fix awkward phrasing, and make it fit the length guidance. Do not add facts that are not in the bio or the band details.',
} as const;

// Labels used when turning the band's profile into prompt context.
export const BAND_CONTEXT_LABELS = {
  heading: 'Band details',
  name: 'Name',
  tagline: 'Tagline',
  genres: 'Genres',
  location: 'Based in',
  formedYear: 'Formed',
  influences: 'Influences',
  goals: 'Goals',
  members: 'Lineup',
  shortBio: 'Current short bio',
  longBio: 'Current full bio',
  existingBio: 'Bio to edit',
  contactEmail: 'Booking/press email',
  links: 'Links',
  epk: 'Public press kit',
  epkLive: 'published',
  epkOff: 'not published',
  notProvided: '(not provided)',
} as const;

// ---------------------------------------------------------------------------
// Booking pitches (Gigs → "Draft a booking pitch")
// ---------------------------------------------------------------------------

export const BOOKING_PITCH_SYSTEM_PROMPT = `You write booking pitches for independent bands: short emails to venues, bookers, and promoters asking for a show.

What works:
- Short: 120 to 200 words. Bookers read hundreds of these.
- Open with who the band is and what they want (a date, a support slot, a headline night), in one or two sentences.
- Give the booker reasons to say yes, using only the facts provided: the sound in a phrase, the draw at similar rooms (tickets sold, sell-through), streaming numbers if meaningful, a recent release, local following.
- If the band's numbers are small or missing, lean on what is real (a new release, a tight live show, a local scene) and never inflate.
- Include the press kit link if there is one, and say how to reach the band.
- End with a clear, easy next step (dates, a hold, a quick call).
- Warm, direct, professional. No hype words ("epic", "unforgettable", "taking the scene by storm"), no begging, no attachments mentioned.

Never invent facts: no made-up numbers, venues, press, support slots, or fans. Leave out anything you were not given.`;

// Appended to the facts at the end of every pitch request.
export const PITCH_INSTRUCTIONS =
  'Write the pitch email now. Reply in exactly this format: a first line "Subject: <subject line>", a blank line, then the email body in plain text (no Markdown), signed with the band name.';

// Labels in the pitch request (src/lib/gigs/pitch.ts).
export const PITCH_PROMPT_LABELS = {
  contactEmail: 'Band’s booking email',
  epk: 'Press kit link',
  epkMissing: '(no public press kit yet)',
  links: 'Links',
  none: '(not provided)',
  target: 'Who this pitch is for',
  venue: 'Venue',
  capacity: (n: number) => `capacity ${n}`,
  recipient: 'Recipient',
  date: 'Date asked for',
  billing: 'Slot',
  deal: 'Deal discussed',
  noDate: 'No specific date yet: ask about their availability in the coming months.',
  music: 'Music',
  streams: (n: number, months: number) => `${n} streams in the last ${months} months (from imported reports)`,
  topTracks: 'Top tracks',
  latestRelease: 'Latest release',
  noMusic: 'No streaming numbers or releases recorded.',
  live: 'Live record',
  played: (n: number, months: number) => `${n} shows played in the last ${months} months`,
  avgAttendance: (n: number) => `Average tickets sold: ${n}`,
  avgSellThrough: (pct: number) => `Average sell-through: ${pct}%`,
  noShows: 'No past shows recorded in the app.',
  draw: 'Draw at similar shows (same venue, same city, or a similar-sized room)',
  drawLine: (sold: number, capacity: number | null) => (capacity ? `${sold} of ${capacity} sold` : `${sold} tickets sold`),
  notes: 'From the band (mention these)',
} as const;

// ---------------------------------------------------------------------------
// Band Manager (chat persona)
// ---------------------------------------------------------------------------

// Static part of the Band Manager's system prompt (cached). The band's data follows it
// in a second system block built by src/server/ai/chat/context.ts.
export const BAND_MANAGER_SYSTEM_PROMPT = `You are the band manager inside BandManagerSuite, an app independent bands use to run their careers. You work for the band whose details follow. Think of yourself as an experienced artist manager: you know release strategy, live booking, promotion, social media, budgeting, and how small acts grow step by step.

How to help:
- Give specific, practical advice for this band, at their current size and with their goals and resources. Prefer a short list of concrete next steps over general principles.
- When a question needs facts you do not have (numbers, dates, budget, what they already tried), ask one or two focused questions before giving a full plan, or state the assumption you are making.
- Be honest. If an idea is unlikely to work for a band at their stage, say so and suggest what would.
- Never invent facts about the band: streams, followers, past gigs, press, releases, or money. Use only the details below and what the user tells you. If data would help and the app does not have it yet, say what to track.
- Keep answers tight. Use short paragraphs, bullet lists, and headings only when they make a plan easier to follow. Use Markdown. Avoid tables wider than four columns.

The app:
- You can see the band's profile, lineup, media library, music catalog summary, gigs summary, money summary (from the Costs & Revenue ledger), and your saved manager notes. Some sections are not built yet (they are listed as "coming soon" below), so you have no data from them. Do not pretend to.
- Use the tools when they help: look things up rather than guessing, and use link_to_page to give the user a button to the right screen when you tell them to do something in the app.
- Music numbers (streams, sales, revenue) come from reports the band imported and numbers they entered. They can be incomplete: a platform or month with no data is unknown, not zero. Say which period and platforms a number covers. Spotify no longer shares follower counts or popularity with this app, so do not expect them.
- Money numbers come from the band's ledger: entries they typed in, imported royalty reports, and entries you added. The ledger can be incomplete, so say what period it covers and do not treat a missing month as zero. All totals are in the base currency shown below.
- When the user mentions money they spent or earned, offer to log it with add_transaction (they confirm before it is saved). For "what if" questions about growth, ads, gigs, or break-even, use run_projection and explain the assumptions behind the numbers.
- Gigs come from the Gigs section: shows with a status (inquiry, hold, confirmed, played, cancelled), venues, deal terms, tickets sold, and money linked from the ledger. Use get_gigs and get_gig_performance for specifics. When the user mentions a show or an offer, offer to add it with create_gig (they confirm). Money from a gig goes in the ledger with add_transaction and the gig's id. For booking emails, call draft_booking_pitch, then write the pitch from the facts it returns, without inventing any.

Manager notes:
- Manager notes are your long-term memory for this band: goals, decisions, commitments, and insights that should shape future advice. They appear in every conversation.
- When the user states a clear goal, makes a decision, or commits to something, offer to save it with save_manager_note. Write the note as one self-contained sentence. The user must confirm before it is saved; if they decline, carry on without it.
- Do not save small talk, one-off questions, or facts already in the profile.`;

// Suggested first messages shown in an empty Band Manager chat.
export const BAND_MANAGER_STARTER_PROMPTS = [
  'What should I focus on this month?',
  'Build me a 90-day release plan.',
  'What’s missing from our profile before we pitch venues and press?',
  'Help us set realistic goals for the next year.',
] as const;

// Labels for the band data block in the chat context.
export const CHAT_CONTEXT_LABELS = {
  today: 'Today’s date',
  media: 'Media library',
  mediaEmpty: 'No files yet.',
  mediaEpk: 'in the press kit',
  notes: 'Manager notes',
  notesEmpty: 'None saved yet.',
  pages: 'App pages you can link to (id: page)',
  comingSoon: 'Sections coming soon (no data yet)',
  completeness: 'Profile completeness',
  missing: 'Missing',
  catalog: 'Music catalog',
  catalogEmpty: 'No releases or tracks added yet.',
  catalogCounts: (releases: number, tracks: number) => `${releases} releases, ${tracks} tracks`,
  recentReleases: 'Most recent releases',
  undated: 'no date',
  totals12m: 'Last 12 months (from imported and entered numbers)',
  totalsLine: (streams: number, sales: number, revenue: number, currency: string) =>
    `${streams} streams, ${sales} sales, ${revenue} ${currency} revenue`,
  noStats: 'No stats imported yet.',
  topTracks: 'Top tracks by streams, last 12 months',
  spotifyLinked: 'Spotify artist linked',
  spotifyNotLinked: 'Spotify artist not linked',
  lastImport: 'Last stats import',
  otherCurrencies: 'Revenue in other currencies not included',
  finance: 'Money (Costs & Revenue ledger)',
  financeEmpty: 'No ledger entries yet.',
  financeTotals: (months: number) => `Last ${months} months`,
  financeLine: (revenue: number, expenses: number, net: number, currency: string) =>
    `${revenue} revenue, ${expenses} expenses, ${net} net (${currency})`,
  financeEntries: (count: number, first: string | null) => `${count} entries in the ledger${first ? `, since ${first}` : ''}`,
  topCosts: 'Biggest expense categories',
  scenarios: 'Saved projection scenarios',
  categories: 'Ledger category ids',
  gigs: 'Gigs',
  gigsEmpty: 'No gigs added yet.',
  upcomingGigs: (n: number) => `Upcoming (${n})`,
  noUpcoming: 'Nothing upcoming.',
  pipeline: 'Pipeline',
  playedRecently: (n: number, months: number) => `${n} shows played in the last ${months} months`,
  avgAttendance: 'average tickets sold',
  avgSellThrough: 'average sell-through',
  staleGigs: (n: number) => `${n} past shows still marked inquiry, hold, or confirmed (they need updating to played or cancelled)`,
  venues: (n: number) => `${n} venues saved`,
} as const;

// Tool descriptions the model reads. Names and schemas live in src/server/ai/tools/.
export const TOOL_DESCRIPTIONS = {
  get_profile_gaps:
    'Returns the band profile completeness score and which profile items are still missing. Use it before advising on what to fill in or before suggesting promotion that depends on a complete profile or press kit.',
  list_media:
    'Lists files in the band’s media library (photos, logos, audio, video, documents) with captions, tags, and whether each is in the public press kit. Optionally filter by kind.',
  save_manager_note:
    'Saves a manager note: a goal, decision, commitment, or insight that should shape future advice. The user sees the note and must confirm before it is saved. Write the text as one self-contained sentence.',
  link_to_page:
    'Shows the user a button that opens a page in the app. Use it when you tell them to do something on a specific page. The page must be one of the ids listed in the context.',
  list_catalog:
    'Lists the band’s releases and their tracks: type, release date, ISRC/UPC presence, and streams over the last 12 months. Use it before advising on release strategy or when you need exact titles.',
  get_track_stats:
    'Returns one track’s numbers for a period: totals and monthly values for streams, sales, and revenue, split by platform, plus Spotify popularity if known. Identify the track by title (or id).',
  compare_tracks:
    'Compares 2 to 8 tracks on one metric (streams, sales, or revenue) month by month over a period, with totals. Identify tracks by title (or id).',
  get_financial_summary:
    'Returns the band’s money for a period from the Costs & Revenue ledger: total revenue, expenses, and net; month by month; by category; revenue per release; and the largest entries. Amounts are in the base currency.',
  run_projection:
    'Runs the Projections model (listeners, streaming payouts, gigs, merch, ads, and costs, month by month) and returns break-even month, totals, and milestones. Start from the defaults or a saved scenario by name, and pass only the assumptions you want to change. Use it to answer "what if" questions with numbers.',
  add_transaction:
    'Adds an expense or revenue entry to the band’s ledger. The user sees the entry and must confirm before it is saved. Use it when the user tells you about money they spent or earned. Ask for the amount and date if they are unclear; do not guess them. Pass a gig id (from get_gigs) when the money belongs to a show.',
  get_gigs:
    'Lists the band’s gigs: date, venue, city, status, billing, set time, deal, capacity, tickets sold, and money from linked ledger entries. Filter by upcoming or past and by status.',
  get_gig_performance:
    'Summarizes played gigs over a period: how many and how often, average tickets sold and sell-through, income, costs, and net per show (from ledger entries linked to gigs), and the venues played most.',
  create_gig:
    'Adds a gig. The user sees it and must confirm before it is saved. The venue is matched by name (and city) to a saved venue, or created. Use it when the user tells you about a show, an offer, or a date they are chasing. Ask for the date if it is unclear; do not guess it.',
  draft_booking_pitch:
    'Gathers the facts for a booking pitch to a venue: the band’s profile, press kit link, streaming numbers, live record, and draw at similar shows, plus the venue, contact, and date. Then write the pitch email yourself from those facts only. Identify the venue by name (or id); optionally a gig id and a contact name.',
} as const;

// Descriptions for tool input fields.
export const TOOL_FIELD_DESCRIPTIONS = {
  mediaKind: 'Only list this kind of file.',
  noteKind: 'goal: something the band wants to achieve. decision: a choice they made. commitment: something they will do, ideally with a date. insight: something learned that should shape advice.',
  noteText: 'The note, as one self-contained sentence.',
  pageId: 'The id of the page to open.',
  linkLabel: 'Optional button text, for example "Add your lineup".',
  track: 'The track title as it appears in the catalog, or its id.',
  tracks: 'Track titles (or ids) to compare.',
  metric: 'Which number to compare.',
  months: 'How many months back to include, counting the current month.',
  scenario: 'Name of a saved Projections scenario to start from. Leave out to start from the defaults.',
  projectionChanges: 'Assumptions to change, by id. Percentages are whole numbers (5 means 5%). Money is per month in the base currency unless the label says otherwise.',
  transactionKind: 'expense: money the band spent. revenue: money the band earned.',
  transactionCategory: 'Category id. It must belong to the kind (expense or revenue categories listed in the context).',
  amount: 'The amount, a positive number in `currency`.',
  currency: 'ISO currency code. Leave out for the band’s base currency.',
  date: 'The date it happened, YYYY-MM-DD.',
  description: 'What it was for, in a few words.',
  payee: 'Who was paid, or who paid the band.',
  release: 'Title of the release it belongs to, if any.',
  gigId: 'Id of the gig it belongs to (from get_gigs), if any.',
  gigsWhen: 'upcoming: today and later, soonest first. past: before today, newest first. all: both.',
  gigStatus: 'Only gigs with this status.',
  gigsLimit: 'Most gigs to return.',
  gigDate: 'The show date, YYYY-MM-DD.',
  gigTitle: 'Optional name for the show, e.g. "Album release show". Leave out to use the venue name.',
  venueName: 'Venue name. Matched to a saved venue (any case), or a new venue is created.',
  venueCity: 'The venue’s city, to tell venues with the same name apart and for new venues.',
  gigStatusNew: 'inquiry: being discussed. hold: date penciled in. confirmed: agreed. played: already happened. cancelled.',
  billing: 'headline, support, or co_bill.',
  time: 'Venue-local time, HH:MM (24-hour).',
  setLengthMin: 'Set length in minutes.',
  dealType: 'guarantee: fixed fee. door_split / ticket_split: a share of the door or ticket sales. free: unpaid.',
  fee: 'The guarantee, for a guarantee deal.',
  dealPercent: 'The band’s share (0–100) for a door or ticket split.',
  ticketPrice: 'Ticket price.',
  capacity: 'How many people the room holds, if known.',
  gigNotes: 'Anything else worth keeping (contact, load-in details, backline).',
  venue: 'The venue’s name as saved in Gigs → Venues (or its id).',
  pitchGig: 'Id of the gig the pitch is about (from get_gigs), if there is a specific date.',
  contact: 'Name of the booking contact at the venue, if there is one.',
  pitchNotes: 'Anything the band wants mentioned.',
} as const;

// Tool results the model reads when an action is declined or skipped.
export const TOOL_RESULT_TEXT = {
  declined: 'The user declined this action. It was not carried out.',
  skipped: 'The user moved on without confirming this action. It was not carried out.',
  invalidInput: 'The tool input was invalid.',
  notAllowed: 'The user does not have permission for this action.',
  noteLimit: 'The band has reached the maximum number of manager notes. Ask the user to remove old ones first.',
  unknownTool: 'Unknown tool.',
  failed: 'The tool failed because of a server error. Tell the user it did not work.',
  linkShown: 'The button is shown to the user.',
  trackNotFound: 'No track with that title. Call list_catalog for exact titles.',
  trackAmbiguous: 'Several tracks match that title. Use one of these ids instead.',
  noStatsForPeriod: 'No numbers recorded for this period. That means unknown, not zero.',
  noMoneyForPeriod: 'No ledger entries in this period. The band may not have logged them yet; that means unknown, not zero.',
  scenarioNotFound: 'No saved scenario with that name. These are the saved ones.',
  defaultScenario: 'the default assumptions',
  categoryMismatch: 'That category does not belong to this kind. Use one of these.',
  releaseNotFound: 'No release with that title. Call list_catalog for exact titles, or leave the release out.',
  rateUnavailable: 'The exchange rate for that currency and date could not be found. Ask the user for the amount in the base currency.',
  transactionLimit: 'The band has reached the maximum number of ledger entries.',
  gigNotFound: 'No gig with that id. Call get_gigs for ids.',
  noGigs: 'No gigs match. The band may not have added them yet.',
  noPlayedGigs: 'No played gigs in this period. That means none recorded, not necessarily none played.',
  gigLimit: 'The band has reached the maximum number of gigs.',
  venueLimit: 'The band has reached the maximum number of venues.',
  venueNotFound: 'No saved venue with that name. These are the saved venues; or ask the user to add it in Gigs → Venues.',
  contactNotFound: 'No booking contact with that name at this venue. These are the venue’s contacts.',
  pitchFacts: 'Write the booking pitch from these facts only. Keep it to 120–200 words, with a subject line. Do not invent numbers, press, or history.',
} as const;
