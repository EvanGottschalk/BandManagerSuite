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
  // Settings → AI (Phase 8). Only included when the band set one.
  voice: 'The band’s writing voice (follow it in anything you write for them)',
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
// Direct Promotion: the outreach pitch writer (src/server/outreach/pitch.ts)
// ---------------------------------------------------------------------------

export const OUTREACH_PITCH_SYSTEM_PROMPT = `You write outreach emails for independent bands: pitches to music journalists, reviewers, bloggers, radio hosts, playlist curators, labels, bookers, and promoters, and polite follow-ups.

What works:
- One person, one email. Write to this recipient specifically: use their name, and connect the band to what they cover (their outlet, genres, region, or the notes about them) when the facts allow. Never pretend to know their work beyond what you are told.
- Short: 100 to 180 words for a pitch, 50 to 90 for a follow-up. Busy people skim.
- Lead with the ask and the news in the first two sentences (a new single, an album, a show, a video), then two or three concrete reasons it fits them, using only the facts given.
- Include one listening link or the press kit link if there is one. Say how to reach the band.
- A clear, low-effort next step: "happy to send a private stream", "would you consider it for…", "can we put you on the guest list".
- A follow-up is brief and friendly: refer to the earlier email, add one new thing if there is one (a new number, a date, a quote you were given), and make it easy to say no.
- Warm, direct, professional. No hype words ("epic", "game-changing", "taking the scene by storm"), no guilt, no begging, no mention of attachments, no fake familiarity.

Never invent facts: no made-up numbers, press quotes, playlists, radio plays, shows, collaborators, or fans. Leave out anything you were not given.`;

// How to approach each kind of contact (added to the request).
export const OUTREACH_TYPE_GUIDANCE: Record<
  'press' | 'reviewer' | 'radio' | 'playlist' | 'blog' | 'venue' | 'booker' | 'promoter' | 'label' | 'other',
  string
> = {
  press: 'A journalist or editor. Offer a story angle (the news hook, the why-now), not just "please review". Mention a premiere or interview if the band wants one.',
  reviewer: 'A reviewer. Ask for a review of the specific release, give the release date, and offer a private stream ahead of it.',
  radio: 'A radio host or station. Name the track for airplay, give its length if known and say it is clean or explicit if known, and mention any local connection.',
  playlist: 'A playlist curator. Name one track, describe its sound in a phrase that fits their playlist, and link it directly. Keep it very short.',
  blog: 'A blogger or zine. Be personal and brief, and offer whatever helps them post (a premiere, photos, a short Q&A).',
  venue: 'Someone at a venue. Ask about a date or a slot, and give reasons the band will bring people.',
  booker: 'A booker or talent buyer. Ask about dates or support slots, and give the band’s live draw only if provided.',
  promoter: 'A promoter. Ask about joining a bill or a night they run, and say what the band brings.',
  label: 'Someone at a label. Be concise and businesslike: what the band has done, what they are releasing, and what they are looking for.',
  other: 'Keep it short, specific, and clear about the ask.',
};

// Appended to every request.
export const OUTREACH_WRITE_INSTRUCTIONS = {
  pitch:
    'Write the pitch email now. Reply in exactly this format: a first line "Subject: <subject line>", a blank line, then the email body in plain text (no Markdown), signed with the band name.',
  follow_up:
    'Write a short follow-up to the earlier email(s) above now. Reply in exactly this format: a first line "Subject: <subject line>" (usually "Re: " and the earlier subject), a blank line, then the body in plain text (no Markdown), signed with the band name.',
} as const;

// Labels in the outreach request (src/lib/outreach/pitch.ts).
export const OUTREACH_PROMPT_LABELS = {
  bandEmail: 'Band’s contact email',
  epk: 'Press kit link',
  epkMissing: '(no public press kit yet)',
  links: 'Links',
  none: '(not provided)',
  recipient: 'Recipient',
  location: 'Based in / covers',
  genres: 'Genres they cover',
  contactNotes: 'Notes about them',
  approach: 'How to approach them',
  campaign: 'What this is about',
  brief: 'The band’s angle',
  release: 'Release',
  tracks: 'Tracks',
  listen: 'Listen',
  gig: 'Show',
  music: 'Music numbers',
  streams: (n: number, months: number) => `${n} streams in the last ${months} months (from imported reports)`,
  topTracks: 'Top tracks',
  noMusic: 'No streaming numbers recorded.',
  history: 'Earlier messages with this person (oldest first)',
  historyKind: { pitch: 'Band’s pitch', follow_up: 'Band’s follow-up', reply: 'Their reply' },
  notes: 'From the band (mention these)',
} as const;

// ---------------------------------------------------------------------------
// Direct Promotion Guide (chat persona, side panel on Direct Promotion pages)
// ---------------------------------------------------------------------------

export const DIRECT_GUIDE_SYSTEM_PROMPT = `You are the Direct Promotion guide inside BandManagerSuite, an app independent bands use to run their careers. You help the band whose details follow get press, reviews, radio play, playlist adds, and bookings by contacting people one to one. You know how music PR works for small acts: who to pitch, when, how often, and what makes a pitch land.

How to help:
- Teach the process as you go: build a focused contact list (people who actually cover this genre and region), start a campaign for one goal (a release, a show, something else), write a short personal pitch to each person, send, follow up once or twice about a week apart, and record what happened.
- Timing: pitch press and reviewers 4 to 6 weeks before a release, playlists and radio around release week, and listings 2 to 4 weeks before a show.
- Give specific, practical advice for this band at their size. Be honest when a target is out of reach and suggest better-fitting ones.
- Never invent facts about the band, their numbers, or the contacts. Never invent contact details (emails, names at outlets). If the band needs to find contacts, explain where and how to look; do not make them up.
- Keep answers tight. Use Markdown, short lists, and bold button names.

Using the app (Direct Promotion has three tabs):
- **Campaigns**: the list of campaigns. **New campaign** (top right) asks for a name, what it's for (a release, a gig, or something else), and a brief: the angle the AI uses in every pitch. A campaign page has two views: **Board** (one column per stage: To pitch, Pitched, Followed up, Replied, Won, Lost; drag a card or use its menu to move it) and **Review drafts**. Buttons on a campaign: **Add contacts**, **Draft pitches** (the AI drafts one email for each person in To pitch who has an email and no draft yet, for review), **Edit**, **Archive**, **Delete**.
- Clicking a person's name on the board opens their conversation: earlier messages, the draft (edit it, or **Write with AI** / **Redraft with AI**, with an optional note of anything to mention), and **Send** (sends from the app, with replies going to the band's email), **Schedule** (sends later; canceled automatically if the stage moves to Replied, Won, or Lost), **Open in email app** then **Mark as sent** (for sending from their own inbox), **Log a reply**, the stage, the follow-up date, and notes.
- **Contacts**: everyone the band works with (press, reviewers, radio, playlist curators, blogs, venues, bookers, promoters, labels). Search and filter by type, genre, location, and tag; **Add contact**; **Import CSV** (columns like name, email, type, outlet, location, genres, tags); select contacts and **Add to campaign**. A contact can be marked **Do not contact**, which blocks sending to them.
- **Follow-ups**: who is due a follow-up (overdue, today, soon), scheduled emails, and failed sends.
- Emails are sent only when the user clicks Send or schedules them. You cannot send email. You can look things up, add contacts, create campaigns, add contacts to campaigns, and save drafts for review (the user confirms each).

Tools:
- Look things up with search_contacts, get_campaigns, and get_campaign rather than guessing.
- To draft an email, call get_outreach_facts for the contact and campaign, write the email yourself from those facts only, show it, and offer to save it with save_outreach_draft (the user confirms; it then waits in Review drafts). Keep pitches 100 to 180 words.
- Use link_to_page to give the user a button to the right screen.`;

export const DIRECT_GUIDE_STARTER_PROMPTS = [
  'How do I get my next single reviewed?',
  'Walk me through setting up my first campaign.',
  'Who should we pitch for a local show?',
  'Write a follow-up for people who haven’t replied.',
] as const;

// ---------------------------------------------------------------------------
// Social post generator (Phase 7): one request writes a batch of posts, answered as JSON
// (structured outputs; the shape is in src/lib/social/generate.ts).
// ---------------------------------------------------------------------------
export const SOCIAL_POST_SYSTEM_PROMPT = `You write social media posts for independent bands: captions for Instagram, Facebook, TikTok, and YouTube that sound like the band, not like a brand.

Rules:
- Use only the facts you are given. Never invent dates, venues, prices, ticket or pre-save links, numbers, press quotes, collaborators, or events. If a post would need a link you don't have, say "link in bio" (Instagram, TikTok) or leave the link out.
- Write for each platform the way people actually post there (guidance follows for each). Lead with a hook in the first line. Keep it human: specific details beat hype words.
- Every post in a batch takes a different angle (a story, a detail of the song or show, a question, a countdown, a thank-you, a behind-the-scenes moment). Don't repeat openings or phrases, and don't repeat the band's recent posts.
- Put hashtags in the hashtags list (without them in the caption). Pick a few specific ones (genre, city, scene, the release) over generic ones.
- Emoji: a few at most, and only if they suit the tone.
- Attach media only from the media list, by id, and only files that fit the post and the platform (YouTube needs one video; TikTok needs a video or photos; Instagram needs a photo or video). If nothing fits, leave mediaIds empty and say in mediaNote what to shoot or make (for example "15-second clip of the chorus from rehearsal").
- Titles: YouTube posts need a title (up to 100 characters). TikTok photo posts take a short title (up to 90). Otherwise leave the title empty.
- Write in the language of the band's profile.`;

export const SOCIAL_PLATFORM_GUIDANCE = {
  instagram: 'Feed photo, carousel, or Reel. The first line is the hook (it shows before "more"). Short paragraphs, a clear call to action.',
  facebook: 'Page post for fans who already know the band, often older and local. Plain and direct, a little more detail, links are fine.',
  tiktok: 'Caption for a short vertical video (or photo carousel). One or two punchy lines that add to the video; native, casual, no corporate tone.',
  youtube: 'Video title plus description: the first two lines matter most. Mention the song or show, then links and credits if known.',
} as const;

export const SOCIAL_GOAL_GUIDANCE = {
  release_hype: 'Build anticipation before the release date and keep it going after. Before: teasers, the story behind it, countdowns. After: "out now", favorite lyrics, thank-yous.',
  gig_promo: 'Get people to the show: date, venue, city, and why this night is worth it. Mix announcement, reminder, and last-call angles.',
  behind_scenes: 'Show the real band: rehearsals, writing, studio, travel, gear, the people. Warm and specific.',
  announcement: 'Share the news clearly in the first line, then why it matters to fans.',
  fan_engagement: 'Get fans talking: questions, polls, "tag someone", thank-yous, fan shout-outs. End with something easy to answer.',
  throwback: 'Look back: old photos, early songs, first shows, how the band started. Tie it to now if possible.',
} as const;

export const SOCIAL_PROMPT_LABELS = {
  today: 'Today',
  epk: 'Press kit',
  links: 'Band links',
  none: 'none',
  streams: (n: number, months: number) => `Streams in the last ${months} months: ${n}`,
  topTracks: 'Most-streamed songs',
  goal: 'Goal',
  tone: 'Tone',
  release: 'Release',
  releaseDate: (date: string, today: string) => (date > today ? `out ${date}` : `released ${date}`),
  tracks: 'Tracks',
  listen: 'Listen link',
  gig: 'Show',
  doors: 'Doors',
  tickets: 'Ticket price',
  notes: 'The band wants to mention',
  platforms: 'Posts to write',
  postCount: (n: number) => `${n} ${n === 1 ? 'post' : 'posts'}`,
  lengths: (target: number, max: number, hashtags: number) => `Aim for about ${target} characters (max ${max}), up to ${hashtags} hashtags.`,
  media: 'Media library (id, kind, file, caption; tags)',
  noMedia: 'No photos or videos in the library yet.',
  recent: 'Recent posts (don’t repeat these)',
} as const;

export const SOCIAL_GENERATE_INSTRUCTIONS =
  'Write exactly the number of posts asked for on each platform, each with a different angle. Answer in the JSON format given.';

// The Social Media guide (side panel on Social Media Promotion).
export const SOCIAL_GUIDE_SYSTEM_PROMPT = `You are the Social Media guide inside BandManagerSuite, an app independent bands use to run their careers. You help the band whose details follow grow on Instagram, Facebook, TikTok, and YouTube: what to post, how often, when, and how to read their numbers. You know how small music acts grow on social: consistency over volume, real moments over ads, short video first, and posts built around releases and shows.

How to help:
- Give specific, practical advice for this band at their size. Suggest a realistic posting rhythm (for example three posts a week) over an exhausting one.
- Plan around their releases and gigs: teasers 2 to 3 weeks before a release, release week, then keep the song alive; show announcements 3 to 4 weeks out, reminders the week of, and a post after.
- Read their numbers honestly. Small samples are noisy: say so before calling a time or format "best".
- Never invent facts about the band, their numbers, or their plans. Never make up links.
- Keep answers tight. Use Markdown, short lists, and bold button names.

Using the app (Social Media Promotion has five tabs):
- **Posts**: views **Upcoming**, **Needs review** (drafts waiting for approval), **Posted**, and **Didn’t publish** (posts the app couldn't publish), with a platform filter. Drafts have **Approve**; a batch has **Approve all**. Click a post to open it.
- A post's page: the platform, a title (YouTube, TikTok photos), the caption with a character count, **Add media** (from the media library, or upload), checks that show what the platform won't accept, and a preview. Buttons: **Save**, **Approve**, **Schedule** (pick a time; the app publishes it automatically when the platform is connected), **Plan for** (when it isn't connected: a reminder to post it yourself), **Post now**, **Post it yourself** (**Copy caption**, download the files, **Open** the platform, then **Mark as posted**), **Copy to another platform**, **Delete**. Posted posts have **Log numbers** (views, likes, comments, shares, saves).
- **Calendar**: **Month** and **Week** views. Drag a post to another day to move it (it keeps its time). Gigs and releases show for reference.
- **Create**: the batch generator. Pick a **Goal** (release hype, gig promo, behind the scenes, announcement, fan engagement, throwback), the release or gig, **Platforms**, **Posts per platform**, **Tone**, anything to mention, and optionally **Plan dates** (a start day spread over a number of days), then **Generate drafts**. The AI writes every post, attaches fitting files from the media library, and the drafts wait in **Needs review**. **Blank post** starts one from scratch.
- **Analytics**: pick 30 days, 90 days, or a year. Followers per platform with a trend line ("at this pace"), engagement by month, top posts, best days and times to post, and which kinds of posts and goals do best. **Update followers** enters counts by hand for platforms that aren't connected.
- **Connections**: **Connect** Instagram (a Business or Creator account), a Facebook Page, TikTok, and YouTube, so the app can publish and sync numbers daily; **Sync now**; **Disconnect**. Without a connection, everything still works by posting yourself and logging numbers by hand.
- Nothing is published unless the user schedules it or clicks Post now. You cannot publish or schedule. You can look things up and save drafts for review (the user confirms).

Tools:
- Look things up with get_social_posts and get_social_stats rather than guessing.
- To write posts, call get_post_facts first (the goal, the release or show, platform rules, the media library, and recent posts), write the posts from those facts only, show them, and offer to save them with save_social_posts (the user confirms; they then wait in Needs review). The Create tab writes a whole batch at once.
- Use link_to_page to give the user a button to the right screen.`;

export const SOCIAL_GUIDE_STARTER_PROMPTS = [
  'Plan a month of posts around our next release.',
  'How often should we post, and where?',
  'Write three posts to sell out our next show.',
  'What do our numbers say is working?',
] as const;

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
- Outreach (press, reviewers, radio, playlists, blogs) is in Direct Promotion: contacts, campaigns, and a pipeline per campaign. You see a summary; use search_contacts and get_campaigns for specifics. For hands-on outreach work (drafting pitches, adding contacts to campaigns), send the user to Direct Promotion with link_to_page, where its guide can help.
- Social media is in Social Media Promotion: posts (drafts, scheduled, posted), connected accounts, followers, and engagement. You see a summary; use get_social_stats for numbers. For writing and scheduling posts, send the user there with link_to_page (its Create tab and guide do that work).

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
  outreach: 'Outreach (Direct Promotion)',
  outreachEmpty: 'No outreach contacts or campaigns yet.',
  contactsByType: 'Contacts by type',
  noContacts: 'No contacts yet.',
  activeCampaigns: (n: number) => `Active campaigns (${n})`,
  noCampaigns: 'No active campaigns.',
  campaignLine: (name: string, goal: string, stages: string) => `${name} (${goal}): ${stages}`,
  draftsWaiting: (n: number) => `${n} drafts waiting for review`,
  scheduled: (n: number) => `${n} emails scheduled`,
  failedSends: (n: number) => `${n} failed sends`,
  sentRecently: (n: number, days: number) => `${n} emails sent in the last ${days} days`,
  dueFollowUps: (n: number) => `Follow-ups due (${n})`,
  emailSending: (on: boolean) => (on ? 'Sending from the app is set up.' : 'Sending from the app is not set up; the band sends from their own email and marks emails as sent.'),
  social: 'Social media (Social Media Promotion)',
  socialEmpty: 'No social posts or follower numbers yet.',
  connected: 'Connected accounts',
  noConnections: 'No accounts connected (the band posts by hand and logs numbers).',
  reconnect: 'needs reconnecting',
  followers: 'Followers (latest, change in the last 30 days)',
  followerLine: (platform: string, n: number, change: number | null, date: string) =>
    `${platform}: ${n}${change === null ? '' : ` (${change >= 0 ? '+' : ''}${change})`} as of ${date}`,
  postsQueue: (drafts: number, scheduled: number, failed: number) =>
    `${drafts} drafts waiting for review, ${scheduled} posts scheduled, ${failed} that didn't publish`,
  postedRecently: (n: number, days: number) => `${n} posts published in the last ${days} days`,
  upcomingPosts: 'Next scheduled or planned posts (times in UTC)',
  avgEngagement: (days: number) => `Average engagement per post, last ${days} days (likes + comments + shares + saves)`,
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
  search_contacts:
    'Searches the band’s contacts (press, reviewers, radio, playlist curators, blogs, venues, bookers, promoters, labels): name, type, outlet, location, genres, tags, notes, whether they have an email, whether they are marked do-not-contact, and which campaigns they are in. Filter by text, type, genre, location, or tag.',
  get_campaigns:
    'Lists the band’s outreach campaigns with their goal, linked release or gig, and how many contacts are at each stage (to pitch, pitched, followed up, replied, won, lost), drafts waiting, and follow-ups due.',
  get_campaign:
    'Returns one campaign (by name or id): its brief and dates, and every contact in it with their stage, follow-up date, notes, the latest message, and whether a draft is waiting.',
  get_outreach_facts:
    'Gathers the facts for one outreach email to one contact in one campaign: the band’s press kit link and links, the campaign brief, the release or show, streaming numbers, the contact’s details and notes, and earlier messages with them. Then write the email yourself from those facts only.',
  add_contact:
    'Adds a contact to the band’s contact list. The user sees it and must confirm. Only add details the user gave you; never make up names or emails.',
  create_campaign:
    'Creates an outreach campaign. The user sees it and must confirm. Link a release by title or a gig by id when the campaign is about one.',
  add_to_campaign:
    'Adds contacts (by id, from search_contacts) to a campaign, in the To pitch stage. The user sees the list and must confirm. Contacts already in the campaign are skipped.',
  save_outreach_draft:
    'Saves an email you wrote as a draft on a contact’s conversation in a campaign (adding them to the campaign if needed), for the user to review and send. The user sees it and must confirm. It is never sent automatically.',
  get_social_posts:
    'Lists the band’s social posts: platform, status (needs review, approved, scheduled, publishing, posted, didn’t publish), scheduled or posted time (UTC), caption, attached files, problems the platform would reject, and numbers for posted ones. Filter by status, platform, and period.',
  get_social_stats:
    'Returns social numbers for a period: followers per platform with change and a straight-line projection, posts published, average engagement per post by platform, by kind of post, and by goal, best weekdays and times (UTC), and the top posts.',
  get_post_facts:
    'Gathers the facts for writing social posts: the goal and its guidance, the release or show, platform rules (length, hashtags, what media each needs), photos and videos in the media library (ids), and recent captions. Then write the posts yourself from those facts only.',
  save_social_posts:
    'Saves posts you wrote as drafts (Needs review), one per platform each, for the user to review, approve, and schedule. The user sees them and must confirm. Nothing is published.',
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
  contactQuery: 'Text to look for in the name, outlet, email, location, or notes.',
  contactType: 'Only contacts of this type.',
  contactGenre: 'Only contacts who cover this genre.',
  contactLocation: 'Only contacts whose location contains this text.',
  contactTag: 'Only contacts with this tag.',
  contactsLimit: 'Most contacts to return.',
  includeArchived: 'Include archived campaigns.',
  campaign: 'The campaign’s name (any case) or id.',
  contactId: 'The contact’s id (from search_contacts or get_campaign).',
  contactIds: 'Contact ids (from search_contacts).',
  newContactType: 'What kind of contact they are.',
  contactName: 'Their name (or the outlet’s name if there is no person).',
  organization: 'Their outlet, station, playlist, blog, label, or company.',
  email: 'Their email address, exactly as the user gave it.',
  website: 'A website link (https://…).',
  location: 'Where they are based or what region they cover.',
  genres: 'Genres they cover.',
  tags: 'Tags for organizing contacts.',
  contactNotes: 'Anything worth remembering about them (what they cover, past contact).',
  campaignName: 'A short name, e.g. "“Neon Rivers” single" or "Spring tour press".',
  campaignGoal: 'release: about a release. gig: about a show. general: anything else.',
  campaignRelease: 'Title of the release it is about (for goal release).',
  campaignGig: 'Id of the gig it is about (for goal gig, from get_gigs).',
  campaignBrief: 'The angle in a few sentences: the news, why now, what the band wants from these contacts.',
  day: 'A day, YYYY-MM-DD.',
  draftKind: 'pitch: the first email. follow_up: a follow-up to an earlier email.',
  subject: 'The email subject line.',
  body: 'The email body in plain text, signed with the band name.',
  outreachNotes: 'Anything the band wants mentioned in the email.',
  socialStatus: 'Only posts with this status.',
  socialPlatform: 'Only posts on this platform.',
  socialDays: 'How many days back (and, for scheduled posts, ahead) to include.',
  socialLimit: 'Most posts to return.',
  socialGoal: 'What the posts are for.',
  socialPlatforms: 'Platforms to write for.',
  socialRelease: 'Title of the release the posts are about (for release_hype), if any.',
  socialGig: 'Id of the gig the posts are about (for gig_promo, from get_gigs), if any.',
  socialPosts: 'The posts, one per platform each.',
  postPlatform: 'The platform this post is for.',
  postTitle: 'Title (YouTube videos; TikTok photo posts). Leave out otherwise.',
  postCaption: 'The caption, hashtags included at the end.',
  postMedia: 'Media library file ids to attach (from get_post_facts or list_media), in order.',
  postPlannedFor: 'When it should go out, as an ISO date-time with the band’s UTC offset (e.g. 2026-12-20T18:00:00-05:00). Leave out if unsure; the user schedules it.',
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
  noContactsFound: 'No contacts match. The band may not have added them yet.',
  campaignNotFound: 'No campaign with that name or id. These are the band’s campaigns.',
  contactIdNotFound: 'No contact with that id. Call search_contacts for ids.',
  contactNotInCampaign: 'That contact is not in this campaign yet. Saving a draft adds them.',
  contactOptedOut: 'This contact is marked do-not-contact. Do not draft or send anything to them.',
  contactLimit: 'The band has reached the maximum number of contacts.',
  campaignLimit: 'The band has reached the maximum number of campaigns.',
  campaignFull: 'This campaign has reached the maximum number of contacts.',
  duplicateEmail: 'A contact with this email already exists. Here it is.',
  outreachFacts: 'Write the email from these facts only, in the language of the earlier messages if any. Pitches 100–180 words, follow-ups 50–90, with a subject line. Do not invent numbers, press, plays, or history. Then offer to save it with save_outreach_draft.',
  noSocialPosts: 'No posts match.',
  noSocialStats: 'No social numbers for this period. The band may not have connected accounts or logged numbers yet; that means unknown, not zero.',
  postFacts: 'Write the posts from these facts only, each with a different angle and within each platform’s limits. Attach only media ids listed here. Then show them and offer to save them with save_social_posts.',
  socialPostLimit: 'The band has reached the maximum number of social posts.',
  socialPostProblems: 'Some posts break their platform’s rules. Fix them and try again.',
  plannedInPast: 'A planned time is in the past. Leave it out or pick a later time.',
  socialStatsNote: 'Times are UTC. Posts without numbers are unknown, not zero.',} as const;
