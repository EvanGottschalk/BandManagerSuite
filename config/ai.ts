// AI settings (Claude via the Anthropic API). Credentials: ANTHROPIC_API_KEY in .env.
// Prompt text (personas, tool descriptions) lives in config/ai_prompts.ts.

// Model used for every AI feature unless a task overrides it.
export const AI_MODEL = 'claude-opus-5-5';

// Server-side refusal fallback: if the model declines, the API retries on a fallback model it picks.
export const AI_FALLBACK_BETA = 'server-side-fallback-2026-07-01';
export const AI_FALLBACKS = 'default';

// Per-task settings. `effort` trades depth for speed/cost: low | medium | high | xhigh | max.
// `chat` covers every chat persona (Band Manager and the Direct and Social promotion guides).
export const AI_TASKS = {
  bio: { effort: 'medium', maxTokens: 16000 },
  pitch: { effort: 'medium', maxTokens: 16000 },
  outreach: { effort: 'medium', maxTokens: 16000 }, // Direct Promotion pitch writer
  social: { effort: 'medium', maxTokens: 32000 }, // Social post generator (a batch of posts)
  chat: { effort: 'high', maxTokens: 32000 },
} as const;

export type AiTask = keyof typeof AI_TASKS;

// Characters of existing profile text included per field in prompts (keeps prompts bounded).
export const AI_CONTEXT_FIELD_MAX_CHARS = 4000;

// ---------------------------------------------------------------------------
// Token budget (per band, per calendar month, UTC)
// ---------------------------------------------------------------------------

// Budget tokens = uncached input + cache writes + output + (cache reads × weight).
// Cache reads cost a fraction of normal input, so they count for less.
export const AI_MONTHLY_TOKEN_BUDGET_PER_BAND = 5_000_000;
export const AI_BUDGET_CACHE_READ_WEIGHT = 0.1;
// Show the "running low" warning once this share of the budget is used.
export const AI_BUDGET_WARNING_RATIO = 0.8;

// ---------------------------------------------------------------------------
// Chat (src/server/ai/chat/)
// ---------------------------------------------------------------------------

// Streaming endpoint the chat panel posts to (src/app/api/ai/chat/route.ts).
export const AI_CHAT_ROUTE = '/api/ai/chat';
export const AI_CHAT_STREAM_HEADERS = {
  'Content-Type': 'application/x-ndjson; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  'X-Accel-Buffering': 'no', // Stops proxies from buffering the stream
} as const;
// Longest a chat turn may run on Vercel (seconds). Next.js needs this as a literal in the
// route file (src/app/api/ai/chat/route.ts); keep the two in step.
export const AI_CHAT_MAX_DURATION_SECONDS = 300;

export const AI_CHAT_LIMITS = {
  messageMaxChars: 8000, // One user message
  maxToolRounds: 8, // Tool calls the AI may chain in one reply before it must answer
  // Older turns are left out of the request once the history passes this size (~50k tokens).
  historyMaxChars: 200_000,
  titleMaxChars: 60, // Thread titles come from the first message, cut to this length
  threadListLimit: 50, // Threads shown in the thread list
  linkLabelMaxChars: 60, // Button text the AI may set on link_to_page
  idMaxChars: 64, // Longest id accepted in a chat request (threads, bands, tool calls)
} as const;

// Query parameter that pre-fills the Band Manager's message box on a new chat
// (/manager?prompt=...). The user still reviews and sends it.
export const MANAGER_PROMPT_PARAM = 'prompt';

// Chat sections, matching the ChatSection enum in prisma/schema.prisma.
export const AI_CHAT_SECTIONS = ['band_manager', 'direct_promo', 'social_promo'] as const;

// Prompt caching: the static persona prompt gets its own breakpoint, and the conversation
// tail is cached automatically (top-level cache_control).
export const AI_CACHE_CONTROL = { type: 'ephemeral' } as const;

// How much band data goes into each chat request's context.
export const AI_CONTEXT_LIMITS = {
  notes: 40, // Most recent manager notes
  mediaItems: 50, // Rows returned by the list_media tool
  recentReleases: 5, // Releases listed in the chat context
  topTracks: 5, // Top tracks listed in the chat context
  catalogReleases: 60, // Releases returned by the list_catalog tool
  statsMonthsDefault: 12, // Period for get_track_stats / compare_tracks when the model gives none
  statsMonthsMax: 36,
  compareMin: 2,
  ambiguousShown: 8, // Candidate tracks listed when a title is ambiguous
  financeMonthsDefault: 12, // Period for get_financial_summary when the model gives none
  financeMonthsMax: 60,
  largestEntries: 10, // Biggest ledger entries returned by get_financial_summary
  topCostCategories: 3, // Expense categories listed in the chat context
  scenariosListed: 10, // Saved projection names listed in the context and tool results
  scenarioNameMaxChars: 80,
  projectionMilestoneEvery: 6, // run_projection returns every Nth month (plus the first and last)
  upcomingGigs: 5, // Upcoming gigs listed in the chat context
  gigsDefault: 20, // Gigs returned by get_gigs when the model gives no limit
  gigsMax: 100,
  gigMonthsDefault: 12, // Period for get_gig_performance and the context's "played" count
  gigMonthsMax: 60,
  venuesListed: 20, // Venue names returned when a venue isn't found
  contactsDefault: 25, // Contacts returned by search_contacts when the model gives no limit
  contactsMax: 100,
  contactNotesChars: 300, // Contact notes per row in search results
  campaignsListed: 30, // Campaigns returned by get_campaigns (and names listed when one isn't found)
  campaignThreads: 200, // Contacts returned by get_campaign
  messagePreviewChars: 400, // Latest message per contact in get_campaign
  socialUpcoming: 5, // Next posts listed in the chat context
  socialRecentDays: 30, // "Posts published in the last N days" and follower change in the context
  socialEngagementDays: 90, // Average engagement window in the context
  socialPostsDefault: 20, // Posts returned by get_social_posts when the model gives no limit
  socialPostsMax: 100,
  socialDaysDefault: 30, // Period for get_social_posts / get_social_stats when the model gives none
  socialDaysMax: 365,
  socialCaptionChars: 500, // Caption per post in tool results
  socialSaveMax: 12, // Posts saved in one save_social_posts call
} as const;

// Manager notes (the Band Manager's memory). Kinds match the ManagerNoteKind enum in prisma/schema.prisma.
export const MANAGER_NOTE_KINDS = ['goal', 'decision', 'commitment', 'insight'] as const;
export const MANAGER_NOTE_LIMITS = {
  textMaxLength: 500,
  maxNotes: 100,
} as const;
