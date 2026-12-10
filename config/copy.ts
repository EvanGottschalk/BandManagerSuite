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
