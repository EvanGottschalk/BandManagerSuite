// User-facing interface text, grouped by area of the app.
// Section names and descriptions live in config/navigation.ts.

export const SHELL_COPY = {
  collapseSidebar: 'Collapse sidebar',
  expandSidebar: 'Expand sidebar',
  mainNavLabel: 'Main navigation',
  mobileNavLabel: 'Sections',
  moreSheetTitle: 'More sections',
  closeSheet: 'Close',
  bandSwitcherLabel: 'Switch band',
  bandSwitcherHeading: 'Your bands',
  createBand: 'Create a band',
  accountMenuLabel: 'Account menu',
  themeHeading: 'Theme',
  signOut: 'Sign out',
  roleLabels: {
    owner: 'Owner',
    member: 'Member',
    viewer: 'Viewer',
  },
} as const;

export const A11Y_COPY = {
  loading: 'Loading',
} as const;

export const THEME_COPY = {
  dark: 'Dark',
  light: 'Light',
  system: 'System',
} as const;

export const SECTION_PLACEHOLDER_COPY = {
  phasePrefix: 'Coming in Phase',
  body: 'This section is on the roadmap. The app shell, theme, sign-in, and bands are live now.',
  planHint: 'See docs/dev_notes/Plans/1 - Initial Development Plan.md for what this section will do.',
} as const;

export const SIGN_IN_COPY = {
  title: 'Sign in',
  subtitle: 'Manage your band like a pro.',
  googleButton: 'Continue with Google',
  emailLabel: 'Email',
  emailPlaceholder: 'you@yourband.com',
  emailButton: 'Email me a sign-in link',
  divider: 'or',
  devTitle: 'Developer login',
  devHint: 'Local development only. Signs in (or creates) the user with this email, no password.',
  devButton: 'Sign in as developer',
  noMethods:
    'No sign-in methods are configured. Set AUTH_GOOGLE_ID/SECRET, AUTH_RESEND_KEY, or AUTH_DEV_LOGIN in .env (see .env.example).',
  error: 'Sign-in didn’t work. Please try again.',
} as const;

export const CHECK_EMAIL_COPY = {
  title: 'Check your email',
  body: 'We sent you a sign-in link. Open it on this device to continue.',
  back: 'Back to sign in',
} as const;

export const ONBOARDING_COPY = {
  title: 'Set up your band',
  subtitle: 'Just the basics for now. You can fill in the full profile later.',
  newBandTitle: 'Add another band',
  nameLabel: 'Band name',
  namePlaceholder: 'Night Delay',
  locationLabel: 'Based in',
  locationPlaceholder: 'City, Country',
  genresLabel: 'Genres',
  genresPlaceholder: 'Indie rock, synth-pop',
  genresHint: 'Separate genres with commas.',
  optional: 'Optional',
  submit: 'Create band',
  submitting: 'Creating…',
  cancel: 'Cancel',
} as const;

export const VALIDATION_COPY = {
  bandNameRequired: 'Your band needs a name.',
  bandNameTooLong: 'That name is too long.',
  locationTooLong: 'That location is too long.',
  tooManyGenres: 'That’s a lot of genres. Keep it to the main ones.',
  genreTooLong: 'One of those genres is too long.',
  tooLong: 'That’s too long.',
  invalidUrl: 'Enter a full link starting with https://',
  invalidEmail: 'Enter a valid email address.',
  formedYearRange: 'Enter a year between 1900 and this year.',
  memberNameRequired: 'Add the member’s name.',
  tooManyMembers: 'That’s the maximum lineup size.',
  tooManyTags: 'That’s a lot of tags. Keep it to the main ones.',
  tagTooLong: 'One of those tags is too long.',
  notAllowed: 'You don’t have permission to do that.',
  noteTextRequired: 'Write the note.',
  tooManyNotes: 'That’s the maximum number of notes. Remove an old one first.',
  notFound: 'That item no longer exists.',
  titleRequired: 'Add a title.',
  invalidIsrc: 'An ISRC looks like US-ABC-26-00001 (12 letters and digits).',
  invalidUpc: 'A UPC or EAN is 12 to 14 digits.',
  invalidDate: 'Enter a valid date.',
  invalidMonth: 'Pick a month.',
  invalidDuration: 'Enter a length like 3:45.',
  invalidNumber: 'Enter a number of 0 or more.',
  numbersRequired: 'Enter at least one number.',
  tooManyReleases: 'That’s the maximum number of releases.',
  tooManyTracks: 'That’s the maximum number of tracks.',
  invalidAmount: 'Enter an amount above 0.',
  invalidRate: 'Enter a rate above 0.',
  rateUnavailable: 'We couldn’t look up the exchange rate. Enter it yourself.',
  descriptionRequired: 'Say what it was for.',
  categoryRequired: 'Pick a category.',
  nameRequired: 'Give it a name.',
  tooManyTransactions: 'That’s the maximum number of ledger entries.',
  tooManyScenarios: 'That’s the maximum number of saved scenarios. Delete an old one first.',
  generic: 'Something went wrong. Please try again.',
} as const;

// Shared form text.
export const FORM_COPY = {
  optional: 'Optional',
  save: 'Save',
  saving: 'Saving…',
  saved: 'Saved',
  cancel: 'Cancel',
  close: 'Close',
  readOnly: 'You have view-only access to this band, so you can’t make changes.',
} as const;

export const PROFILE_COPY = {
  tabsLabel: 'Band profile pages',
  basicsHeading: 'Basics',
  nameLabel: 'Band name',
  taglineLabel: 'Tagline',
  taglinePlaceholder: 'One line that sums up your sound',
  locationLabel: 'Based in',
  locationPlaceholder: 'City, Country',
  formedYearLabel: 'Formed in',
  formedYearPlaceholder: 'Year',
  genresLabel: 'Genres',
  genresPlaceholder: 'Indie rock, synth-pop',
  genresHint: 'Separate genres with commas.',
  bioHeading: 'Bio',
  bioShortLabel: 'Short bio',
  bioShortHint: 'Two or three sentences. Used on streaming profiles and in pitches.',
  bioLongLabel: 'Full bio',
  bioLongHint: 'A few paragraphs for your press kit.',
  storyHeading: 'Story and direction',
  influencesLabel: 'Influences',
  influencesPlaceholder: 'Artists, scenes, films, books…',
  goalsLabel: 'Goals',
  goalsPlaceholder: 'Where do you want the band to be in a year? In five?',
  goalsHint: 'Private. Helps the AI give better advice.',
  contactHeading: 'Contact and links',
  contactEmailLabel: 'Booking and press email',
  contactEmailPlaceholder: 'booking@yourband.com',
  contactEmailHint: 'Shown on your public press kit.',
  save: 'Save profile',
} as const;

export const BIO_AI_COPY = {
  write: 'Write with AI',
  tighten: 'Tighten with AI',
  working: 'Writing…',
  undo: 'Undo',
  hint: 'The AI uses your saved profile, so save your other changes first. Review what it writes before saving.',
} as const;

export const AI_ERROR_COPY = {
  notConfigured: 'AI isn’t set up yet. Add ANTHROPIC_API_KEY to .env (see .env.example).',
  rateLimited: 'The AI is busy right now. Try again in a minute.',
  refused: 'The AI declined this one. Try rewording the profile text.',
  truncated: 'The AI’s answer was cut off. Please try again.',
  emptyTighten: 'Write or paste a bio first, then tighten it.',
  budgetExhausted: 'Your band has used this month’s AI allowance. It resets on the 1st (UTC).',
  interrupted: 'The connection dropped before the answer finished. Please try again.',
  nothingToConfirm: 'That action is no longer waiting for you. Send a new message instead.',
  messageTooLong: 'That message is too long. Try splitting it up.',
  threadNotFound: 'That conversation no longer exists.',
  generic: 'The AI couldn’t finish. Please try again.',
} as const;

export const COMPLETENESS_COPY = {
  title: 'Profile completeness',
  body: 'The AI uses this profile for everything it writes. The more you fill in, the better it gets.',
  missingHeading: 'Still missing',
  complete: 'Your profile is complete. Nice.',
  meterLabel: 'Profile completeness',
} as const;

export const MEMBERS_COPY = {
  heading: 'Lineup',
  description: 'The people in the band. Shown on your press kit, in this order.',
  add: 'Add member',
  emptyTitle: 'No members yet',
  emptyBody: 'Add everyone in the lineup so the AI and your press kit know who’s in the band.',
  dialogAddTitle: 'Add member',
  dialogEditTitle: 'Edit member',
  nameLabel: 'Name',
  roleLabel: 'Role',
  rolePlaceholder: 'Vocals, guitar',
  bioLabel: 'Bio',
  bioPlaceholder: 'A sentence or two about them',
  edit: 'Edit',
  remove: 'Remove',
  confirmRemove: 'Confirm remove',
  moveUp: 'Move up',
  moveDown: 'Move down',
  limitReached: 'That’s the maximum lineup size.',
} as const;

export const MEDIA_COPY = {
  heading: 'Media library',
  description: 'Photos, logos, audio, video, and press documents. Mark files to include them in your press kit.',
  upload: 'Upload files',
  uploading: 'Uploading…',
  filterLabel: 'Filter by type',
  filterAll: 'All',
  kindLabels: {
    photo: 'Photo',
    logo: 'Logo',
    audio: 'Audio',
    video: 'Video',
    document: 'Document',
  },
  kindPluralLabels: {
    photo: 'Photos',
    logo: 'Logos',
    audio: 'Audio',
    video: 'Video',
    document: 'Documents',
  },
  emptyTitle: 'No files yet',
  emptyBody: 'Upload band photos, your logo, tracks, videos, or a press kit PDF.',
  emptyFilteredTitle: 'Nothing here',
  emptyFilteredBody: 'No files of this type yet.',
  storageMissingTitle: 'File storage isn’t set up',
  storageMissingBody:
    'Set STORAGE_DRIVER in .env: "r2" with your Cloudflare R2 keys, or "local" for development (see .env.example).',
  inEpkBadge: 'In EPK',
  edit: 'Edit',
  download: 'Download',
  remove: 'Delete',
  confirmRemove: 'Confirm delete',
  dialogTitle: 'Edit file',
  kindLabel: 'Type',
  captionLabel: 'Caption',
  captionPlaceholder: 'Photo credit, track name, or a short description',
  tagsLabel: 'Tags',
  tagsPlaceholder: 'live, 2026, press',
  tagsHint: 'Separate tags with commas.',
  inEpkLabel: 'Include in press kit',
  inEpkHint: 'Shown and downloadable on your public EPK.',
  tooLarge: (file: string, limit: string) => `${file} is over the ${limit} limit for this type.`,
  unsupported: (file: string) => `${file} isn’t a supported file type.`,
  uploadFailed: (file: string) => `${file} didn’t upload. Please try again.`,
  tooManyFiles: (max: number) => `Upload up to ${max} files at a time.`,
  dismiss: 'Dismiss',
} as const;

// Units for human-readable file sizes (src/lib/format.ts).
export const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export const EPK_COPY = {
  cardTitle: 'Electronic press kit',
  cardBody: 'A public page with your bio, lineup, photos, links, and press assets. Send it to venues, press, and playlists.',
  statusLive: 'Live',
  statusOff: 'Not published',
  publish: 'Publish EPK',
  unpublish: 'Unpublish',
  open: 'Open EPK',
  copyLink: 'Copy link',
  copied: 'Copied',
  ownerOnly: 'Only band owners can publish or unpublish the press kit.',
  // Public page
  metaTitleSuffix: 'Press kit',
  aboutHeading: 'About',
  lineupHeading: 'Lineup',
  photosHeading: 'Photos',
  linksHeading: 'Listen and follow',
  pressAssetsHeading: 'Press assets',
  contactHeading: 'Booking and press',
  formedPrefix: 'Formed',
  download: 'Download',
} as const;

// Shared chat panel (Band Manager now; promotion guides later).
export const CHAT_COPY = {
  inputLabel: 'Message',
  send: 'Send',
  stop: 'Stop',
  thinking: 'Thinking',
  retry: 'Try again',
  enterHint: 'Enter to send · Shift+Enter for a new line',
  viewOnly: 'You have view-only access, so you can read conversations but not send messages.',
  youLabel: 'You',
  confirm: 'Confirm',
  decline: 'Not now',
  awaitingHint: 'Confirm or decline the action above, or just keep chatting to skip it.',
  noReply: 'This message didn’t get a reply.',
  stopped: 'Stopped.',
  logLabel: 'Conversation',
  toolStatus: {
    pending: 'Waiting for you',
    running: 'Working…',
    ok: 'Done',
    error: 'Didn’t work',
    declined: 'Declined',
    skipped: 'Skipped',
  },
  decisionYes: 'Confirmed',
  decisionNo: 'Declined',
} as const;

// Labels for tool calls shown in the chat (keyed by tool name).
export const TOOL_CARD_COPY = {
  get_profile_gaps: 'Checked your profile',
  list_media: 'Looked through your media library',
  save_manager_note: 'Save a manager note',
  link_to_page: 'Open page',
  list_catalog: 'Looked through your catalog',
  get_track_stats: 'Checked track stats',
  compare_tracks: 'Compared tracks',
  get_financial_summary: 'Checked your finances',
  run_projection: 'Ran a projection',
  add_transaction: 'Add to the ledger',
  unknown: 'Used a tool',
} as const;

export const MANAGER_COPY = {
  newChat: 'New chat',
  threadsHeading: 'Conversations',
  threadsButton: 'Chats',
  notesButton: 'Notes',
  noThreads: 'No conversations yet.',
  untitled: 'New conversation',
  deleteThread: 'Delete conversation',
  confirmDelete: 'Delete',
  emptyTitle: 'What are we working on?',
  emptyBody:
    'Your band manager knows your profile, lineup, media library, and saved notes. Ask for a plan, a second opinion, or your next step.',
  inputPlaceholder: 'Ask your band manager…',
  starterHeading: 'Try one of these',
} as const;

export const NOTES_COPY = {
  heading: 'Manager notes',
  description: 'Goals, decisions, and commitments your band manager remembers in every conversation.',
  add: 'Add note',
  empty: 'No notes yet. Add one, or tell your band manager about a goal and it will offer to save it.',
  kindLabel: 'Type',
  textLabel: 'Note',
  textPlaceholder: 'We want to play 20 shows outside our home city this year.',
  kinds: {
    goal: 'Goal',
    decision: 'Decision',
    commitment: 'Commitment',
    insight: 'Insight',
  },
  edit: 'Edit',
  remove: 'Remove',
  confirmRemove: 'Confirm remove',
  dialogAddTitle: 'Add manager note',
  dialogEditTitle: 'Edit manager note',
  limitReached: 'That’s the maximum number of notes. Remove an old one first.',
} as const;

export const AI_USAGE_COPY = {
  label: 'AI use this month',
  low: 'Running low. The allowance resets on the 1st.',
  exhausted: 'Used up for this month. It resets on the 1st.',
} as const;

// ---------------------------------------------------------------------------
// Music Manager (Phase 3)
// ---------------------------------------------------------------------------

export const MUSIC_COPY = {
  tabsLabel: 'Music Manager pages',
  // Catalog
  newRelease: 'New release',
  emptyTitle: 'Your catalog is empty',
  emptyBody:
    'Add your releases and their tracks by hand, or link your Spotify artist and import them. Stats come next: import reports from Spotify for Artists, DistroKid, or Bandcamp.',
  linkSpotify: 'Link Spotify',
  releasesHeading: 'Releases',
  looseTracksHeading: 'Tracks without a release',
  looseTracksBody: 'Created by a stats import. Move each one onto a release, or remove it.',
  trackCount: (n: number) => `${n} ${n === 1 ? 'track' : 'tracks'}`,
  noDate: 'No release date',
  limitReached: 'That’s the maximum number of releases.',
  fromSpotify: 'From Spotify',
} as const;

export const RELEASE_COPY = {
  dialogAddTitle: 'New release',
  dialogEditTitle: 'Edit release',
  titleLabel: 'Title',
  typeLabel: 'Type',
  dateLabel: 'Release date',
  upcLabel: 'UPC / EAN',
  upcPlaceholder: '12–14 digits',
  labelLabel: 'Label',
  labelPlaceholder: 'Self-released',
  notesLabel: 'Notes',
  notesPlaceholder: 'Credits, the story behind it, anything your band manager should know.',
  back: 'All releases',
  edit: 'Edit',
  remove: 'Delete release',
  confirmRemove: (tracks: number) =>
    tracks > 0 ? `Delete it and its ${tracks} ${tracks === 1 ? 'track' : 'tracks'}` : 'Confirm delete',
  removeHint: 'Deleting a release also deletes its tracks and their stats.',
  openOnSpotify: 'Open on Spotify',
  statsHeading: 'Streams by month',
  statsEmpty: 'No stats for this release yet.',
  statsLink: 'See all stats',
  details: { upc: 'UPC', label: 'Label', type: 'Type', date: 'Released' },
} as const;

export const ARTWORK_COPY = {
  label: 'Artwork',
  alt: (title: string) => `Artwork for ${title}`,
  change: 'Change artwork',
  choose: 'Choose artwork',
  remove: 'Remove artwork',
  dialogTitle: 'Choose artwork',
  dialogBody: 'Pick an image from your media library, or upload a new one (it’s added to the library too).',
  upload: 'Upload image',
  uploading: 'Uploading…',
  empty: 'No images in your media library yet.',
  storageMissing: 'File storage isn’t set up, so new images can’t be uploaded yet.',
  selected: 'Current artwork',
} as const;

export const TRACK_COPY = {
  heading: 'Tracks',
  add: 'Add track',
  empty: 'No tracks yet.',
  dialogAddTitle: 'Add track',
  dialogEditTitle: 'Edit track',
  titleLabel: 'Title',
  isrcLabel: 'ISRC',
  isrcPlaceholder: 'US-ABC-26-00001',
  isrcHint: 'Used to match sales reports to this song.',
  durationLabel: 'Length',
  durationPlaceholder: '3:45',
  releaseLabel: 'Release',
  noRelease: 'No release',
  edit: 'Edit',
  remove: 'Remove',
  confirmRemove: 'Confirm remove',
  moveUp: 'Move up',
  moveDown: 'Move down',
  stats: 'Stats',
  addNumbers: 'Add numbers',
  limitReached: 'That’s the maximum number of tracks on a release.',
  total: (value: string) => `${value} streams`,
  popularity: (value: number) => `Spotify popularity ${value}`,
  columns: { number: '#', title: 'Title', length: 'Length', streams: 'Streams (12 mo)' },
} as const;

export const MANUAL_STAT_COPY = {
  dialogTitle: (track: string) => `Add numbers for ${track}`,
  body: 'For numbers you only see in a dashboard. Entering the same platform and month again replaces it.',
  platformLabel: 'Platform',
  monthLabel: 'Month',
  streamsLabel: 'Streams',
  salesLabel: 'Sales',
  revenueLabel: (currency: string) => `Revenue (${currency})`,
} as const;

export const STATS_COPY = {
  metricLabel: 'Show',
  rangeLabel: 'Period',
  totalLabel: (metric: string) => `Total ${metric.toLowerCase()}`,
  topPlatform: 'Top platform',
  topTrack: 'Top track',
  trackCount: 'Tracks with numbers',
  overTimeHeading: 'Over time, by platform',
  byPlatformHeading: 'By platform',
  topTracksHeading: 'Top tracks',
  compareHeading: 'Compare tracks',
  compareHint: (max: number) => `Pick up to ${max} tracks to compare month by month.`,
  compareAdd: 'Add a track',
  compareRemove: (title: string) => `Remove ${title} from the comparison`,
  compareEmpty: 'Pick tracks above to compare them.',
  trackOption: (title: string, release: string | null) => (release ? `${title} (${release})` : title),
  none: '—',
  emptyTitle: 'No stats yet',
  emptyBody:
    'Import a report from Spotify for Artists, DistroKid, or Bandcamp, or add numbers to a track by hand. Charts appear here as soon as there’s data.',
  emptyCatalogBody: 'Add your releases first (or link Spotify), then import stats.',
  importCta: 'Import stats',
  catalogCta: 'Go to catalog',
  noDataInRange: 'Nothing in this period. Try a longer one.',
  otherCurrencies: (list: string, currency: string) =>
    `Revenue in ${list} isn’t included in these ${currency} totals.`,
  showTable: 'Show as table',
  hideTable: 'Hide table',
  tableMonth: 'Month',
  tableTotal: 'Total',
  tableTrack: 'Track',
  tablePlatform: 'Platform',
  sourcesNote:
    'When two sources report the same song, platform, and month, only one counts: hand-entered numbers first, then Spotify for Artists, then DistroKid or Bandcamp, then other files.',
  popularityHeading: 'Spotify popularity',
  followersLabel: 'Spotify followers',
} as const;

export const IMPORT_COPY = {
  heading: 'Import stats from a file',
  description:
    'Upload a CSV report. Rows are matched to your tracks by ISRC, then by title. Importing the same period again replaces the earlier numbers from that source.',
  sourceLabel: 'Where is the file from?',
  fileLabel: 'CSV file',
  chooseFile: 'Choose file',
  changeFile: 'Choose another file',
  templateLink: 'Download the template',
  readError: 'That file couldn’t be read as CSV.',
  tooLarge: (max: string) => `That file is larger than ${max}.`,
  tooManyRows: (max: string) => `That file has more than ${max} rows. Split it into smaller files.`,
  noRows: 'That file has no data rows.',
  mappingHeading: 'Columns',
  mappingBody: 'We guessed which column holds what. Fix anything that’s wrong.',
  notInFile: 'Not in this file',
  platformLabel: 'Platform for every row',
  monthLabel: 'Month for every row',
  monthHint: 'This file has no date column, so pick the month it covers.',
  trackLabel: 'Song for every row',
  trackHint: 'This file has no song column, so pick the song it covers.',
  chooseTrack: 'Choose a song',
  previewHeading: 'First rows',
  createMissing: 'Add songs that aren’t in my catalog as new tracks',
  createMissingHint: 'They appear under “Tracks without a release” so you can move them onto a release.',
  check: 'Check file',
  checking: 'Checking…',
  import: 'Import',
  importing: 'Importing…',
  resultHeading: 'Ready to import',
  doneHeading: 'Import finished',
  targetsLabel: 'Save to',
  targetStats: 'Song numbers in Music → Stats',
  targetStatsHint: 'Streams, sales, and earnings per song, platform, and period.',
  targetLedger: 'Earnings as revenue in Costs & Revenue',
  targetLedgerHint: 'One entry per month, store, and release. Other currencies are converted.',
  targetLedgerNeedsRevenue: 'Pick the earnings column above to add this file’s earnings to Costs & Revenue.',
  noTarget: 'Choose where to save this file.',
  summary: {
    rowsRead: 'Rows in file',
    statRows: 'Numbers to save (after grouping by song, platform, and period)',
    matched: 'Songs matched',
    created: 'New tracks to create',
    unmatched: 'Songs not in your catalog',
    skipped: 'Rows skipped',
    ledgerEntries: 'Revenue entries for Costs & Revenue',
    ledgerTotal: 'Revenue total',
    ledgerNoRate: 'Entries left out (no exchange rate found)',
  },
  skipReasons: {
    noDate: 'no readable date',
    noSong: 'no song title or ISRC',
    noNumbers: 'no numbers',
    otherCurrency: 'revenue in a second currency',
  },
  unmatchedHeading: 'Not in your catalog',
  unmatchedMore: (n: number) => `…and ${n} more`,
  nothingToImport: 'Nothing in this file can be saved. Check the columns, or allow new tracks.',
  done: (rows: number, entries: number) => {
    const parts = [
      rows > 0 ? `${rows} ${rows === 1 ? 'row' : 'rows'} of song numbers` : null,
      entries > 0 ? `${entries} revenue ${entries === 1 ? 'entry' : 'entries'}` : null,
    ].filter(Boolean);
    return `Saved ${parts.join(' and ')}.`;
  },
  viewStats: 'View stats',
  viewLedger: 'View ledger',
  startOver: 'Import another file',
  historyHeading: 'Past imports',
  historyEmpty: 'No imports yet.',
  historyRows: (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`,
  historyEntries: (n: number) => `${n} revenue ${n === 1 ? 'entry' : 'entries'}`,
  undo: 'Undo',
  confirmUndo: 'Remove what it saved',
  undoHint: 'Removes the numbers and revenue entries this import saved (unless a later import replaced them).',
} as const;

// ---------------------------------------------------------------------------
// Costs & Revenue (Phase 4)
// ---------------------------------------------------------------------------

export const FINANCE_COPY = {
  tabsLabel: 'Costs & Revenue pages',
  rangeLabel: 'Period',
  revenue: 'Revenue',
  expenses: 'Expenses',
  net: 'Net',
  biggestCost: 'Biggest cost',
  entriesLabel: 'Entries',
  none: '—',
  emptyTitle: 'No money tracked yet',
  emptyBody:
    'Log what you spend and earn on the Ledger, or import a DistroKid or Bandcamp report to bring in your earnings. Charts appear here as soon as there’s data.',
  addEntry: 'Add an entry',
  importReport: 'Import a report',
  noDataInRange: 'Nothing in this period. Try a longer one.',
  monthlyHeading: 'Revenue and expenses by month',
  netHeading: 'Running total',
  netSeries: 'Net so far',
  expensesByCategory: 'Where the money goes',
  revenueByCategory: 'Where the money comes from',
  revenueByRelease: 'Revenue by release',
  revenueByReleaseEmpty:
    'Link revenue entries to a release, or import a DistroKid or Bandcamp report, to see which releases earn the most.',
  revenueByGig: 'Revenue by gig',
  revenueByGigSoon: 'Coming with the Gigs section: each show’s income and costs will appear here.',
  nothingYet: 'Nothing yet.',
  currencyNote: (currency: string) =>
    `All amounts in ${currency}. Entries in other currencies are converted at the exchange rate on their date.`,
  openLedger: 'Open ledger',
} as const;

export const LEDGER_COPY = {
  add: 'Add entry',
  dialogAddTitle: 'New entry',
  dialogEditTitle: 'Edit entry',
  kindLabel: 'Type',
  categoryLabel: 'Category',
  dateLabel: 'Date',
  amountLabel: 'Amount',
  currencyLabel: 'Currency',
  rateLabel: (currency: string, base: string) => `Exchange rate (1 ${currency} in ${base})`,
  rateHint: 'Leave empty to use the reference rate on the entry date, or enter your bank’s rate.',
  lookupRate: 'Look up',
  lookingUp: 'Looking up…',
  converted: (amount: string) => `≈ ${amount}`,
  descriptionLabel: 'Description',
  descriptionPlaceholder: 'Mastering for the new single',
  payeeLabel: { expense: 'Paid to', revenue: 'Paid by' },
  notesLabel: 'Notes',
  releaseLabel: 'Release',
  noRelease: 'None',
  allKinds: 'All',
  kindFilterLabel: 'Show',
  categoryFilter: 'Category',
  allCategories: 'All categories',
  releaseFilter: 'Release',
  allReleases: 'All releases',
  rangeLabel: 'Period',
  searchLabel: 'Search',
  searchPlaceholder: 'Description, payee, or notes',
  clearFilters: 'Clear filters',
  columns: { date: 'Date', description: 'Description', category: 'Category', release: 'Release', amount: 'Amount', actions: 'Actions' },
  edit: 'Edit',
  remove: 'Delete',
  confirmRemove: 'Confirm delete',
  editLabel: (description: string) => `Edit ${description}`,
  removeLabel: (description: string) => `Delete ${description}`,
  emptyTitle: 'No entries yet',
  emptyBody: 'Add what you spend and earn: recording, gear, ads, gig fees, merch sales, royalties.',
  noMatches: 'Nothing matches these filters.',
  sources: { manual: null, import: 'Imported', ai: 'Added by your band manager' },
  importedHint: 'Importing the same report again replaces this entry.',
  newer: 'Newer',
  older: 'Older',
  pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,
  importedDescription: (source: string, platform: string, month: string, release: string | null) =>
    [source, platform, month, release].filter(Boolean).join(' · '),
  signedAmount: (kind: 'expense' | 'revenue', amount: string) => (kind === 'expense' ? `−${amount}` : `+${amount}`),
} as const;

export const PROJECTION_COPY = {
  intro: 'Change the assumptions and watch the numbers move. Amounts are per month unless they say otherwise.',
  scenarioLabel: 'Scenario',
  unsaved: 'New scenario (not saved)',
  nameLabel: 'Scenario name',
  namePlaceholder: 'Summer tour + ads',
  save: 'Save',
  saveAsNew: 'Save as new',
  saved: 'Saved',
  remove: 'Delete',
  confirmRemove: 'Confirm delete',
  reset: 'Reset to defaults',
  useMyNumbers: 'Use my numbers',
  usedMyNumbers: (fields: string, months: number) => `Filled in ${fields} from your last ${months} full months.`,
  noBaseline: 'There isn’t enough data yet. Log expenses on the Ledger or import streams in Music, then try again.',
  readOnly: 'You have view-only access, so you can try scenarios but not save them.',
  breakEven: 'Break-even',
  breakEvenValue: (month: number, label: string) => `Month ${month} (${label})`,
  breakEvenNow: 'From the first month',
  never: 'Not within this period',
  netTotal: (months: number) => `Net after ${months} months`,
  endMonthly: 'Monthly net at the end',
  endFans: 'Listeners at the end',
  cumulativeHeading: 'Running total',
  mixHeading: 'Monthly revenue by source',
  mixSeries: { streaming: 'Streaming', tickets: 'Tickets', merch: 'Merch' },
  compareLabel: 'Compare with saved scenarios',
  compareHint: (max: number) => `Up to ${max}.`,
  current: 'This scenario',
  tableHeading: 'Month by month',
  tableColumns: { month: 'Month', fans: 'Listeners', revenue: 'Revenue', costs: 'Costs', net: 'Net', cumulative: 'Running total' },
  monthN: (n: number, label: string) => `${n} · ${label}`,
  percent: (value: string) => `${value}%`,
  percentSign: '%',
  ask: 'Ask the Band Manager about this',
  askPrompt: (name: string, assumptions: string, results: string) =>
    `I made a projection in Costs & Revenue ("${name}").\n\nAssumptions:\n${assumptions}\n\nResults:\n${results}\n\nIs this realistic for us, and what would you change to break even sooner?`,
  line: (label: string, value: string) => `- ${label}: ${value}`,
  disclaimer: 'A projection is only as good as its assumptions. Use it to compare choices, not as a promise.',
  savedList: 'Saved scenarios',
  noSaved: 'No saved scenarios yet.',
} as const;

export const FINANCE_IMPORT_COPY = {
  heading: 'Import a royalty or sales report',
  description:
    'Upload a DistroKid or Bandcamp report (or your own CSV). Earnings become revenue entries, one per month, store, and release; importing the same report again replaces them. You can save the per-song numbers to Music → Stats at the same time.',
} as const;

export const SPOTIFY_COPY = {
  heading: 'Spotify',
  description:
    'Link your Spotify artist to import your releases and tracks (with ISRCs and artwork). The catalog re-syncs every day; new releases appear on their own.',
  limitsNote:
    'Spotify no longer shares stream counts, followers, or popularity with apps like this one. For streams, import a Spotify for Artists export on the Import tab.',
  notConfigured:
    'Spotify isn’t set up on this server yet. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to .env (see .env.example).',
  searchLabel: 'Find your artist',
  searchPlaceholder: 'Artist name, or paste your Spotify artist link',
  search: 'Search',
  searching: 'Searching…',
  noResults: 'No artists found. Try the exact name, or paste your artist link.',
  link: 'This is us',
  linking: 'Linking…',
  linkedAs: 'Linked artist',
  open: 'Open on Spotify',
  syncNow: 'Sync now',
  syncing: 'Syncing…',
  unlink: 'Unlink',
  confirmUnlink: 'Confirm unlink',
  unlinkHint: 'Unlinking keeps your releases and tracks; they just stop syncing.',
  lastSynced: (when: string) => `Last synced ${when}`,
  neverSynced: 'Not synced yet',
  syncFailed: 'The last sync failed:',
  syncResult: (r: { releases: number; tracks: number; updated: number }) =>
    `Synced: ${r.releases} new ${r.releases === 1 ? 'release' : 'releases'}, ${r.tracks} new ${r.tracks === 1 ? 'track' : 'tracks'}, ${r.updated} updated.`,
  followers: (n: string) => `${n} followers`,
  readOnly: 'Only members and owners can change the Spotify link.',
  errors: {
    notConfigured: 'Spotify isn’t set up on this server.',
    rateLimited: 'Spotify is busy right now. Try again in a minute.',
    notFound: 'Spotify couldn’t find that artist.',
    failed: 'Spotify didn’t respond as expected. Try again later.',
    alreadyLinked: 'This band is already linked to a Spotify artist. Unlink it first.',
  },
} as const;

export const NOT_FOUND_COPY = {
  title: '404',
  message: 'That page went off-stage.',
  cta: 'Back to the app',
} as const;

export const ERROR_COPY = {
  title: 'Something went wrong',
  message: 'We hit a snag. You can try again, or head back home.',
  retry: 'Try again',
  home: 'Go home',
} as const;
