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
  generic: 'Something went wrong. Please try again.',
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
