// Authentication settings (Auth.js). Secrets live in .env, see .env.example.

export const AUTH_ROUTES = {
  signIn: '/signin',
  checkEmail: '/signin/check-email', // Shown after requesting a magic link
  onboarding: '/onboarding', // Create-a-band flow for users without a band
  apiBase: '/api/auth',
} as const;

// Provider ids used with Auth.js `signIn(id)`.
export const AUTH_PROVIDER_IDS = {
  google: 'google',
  email: 'resend',
  dev: 'dev-login',
} as const;

// "From" address on magic-link sign-in emails sent through Resend.
// TODO: replace with an address on a domain verified in Resend.
export const AUTH_EMAIL_FROM = 'BandManagerSuite <onboarding@resend.dev>';

// Query param on /onboarding that lets a user who already has a band create another one.
export const ONBOARDING_NEW_BAND_PARAM = 'new';
