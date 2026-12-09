// Seed data for local development (prisma/seed.ts → `npm run db:seed`).
// Night Delay is the first band in the app. Profile fields are intentionally left
// empty so nothing about the real band is invented. Fill them in through the app (Phase 1).

export const DEMO_USER = {
  email: 'dev@bandmanagersuite.local', // Sign in with this through the dev login (AUTH_DEV_LOGIN=true)
  name: 'Dev User',
} as const;

export const DEMO_BANDS = [
  {
    slug: 'night-delay',
    name: 'Night Delay',
  },
] as const;
