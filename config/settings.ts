// Settings (Phase 8): tabs, account and band limits, invites, AI preferences, notifications,
// data export, and the welcome tour. Interface text: config/copy.ts (SETTINGS_COPY and friends).
// PWA and push settings: config/pwa.ts.
import type { MembershipRole } from '@/generated/prisma/enums';
import type { NavSectionId } from './navigation';

export const SETTINGS_ROUTE_PREFIX = '/settings';
export const SETTINGS_BAND_ROUTE = `${SETTINGS_ROUTE_PREFIX}/band`;
export const SETTINGS_APPEARANCE_ROUTE = `${SETTINGS_ROUTE_PREFIX}/appearance`;
export const SETTINGS_CONNECTIONS_ROUTE = `${SETTINGS_ROUTE_PREFIX}/connections`;
export const SETTINGS_AI_ROUTE = `${SETTINGS_ROUTE_PREFIX}/ai`;
export const SETTINGS_NOTIFICATIONS_ROUTE = `${SETTINGS_ROUTE_PREFIX}/notifications`;
export const SETTINGS_DATA_ROUTE = `${SETTINGS_ROUTE_PREFIX}/data`;

// Section tabs, in order. The first is the section's own page.
export const SETTINGS_TABS = [
  { id: 'account', label: 'Account', href: SETTINGS_ROUTE_PREFIX },
  { id: 'band', label: 'Band & members', href: SETTINGS_BAND_ROUTE },
  { id: 'appearance', label: 'Appearance & app', href: SETTINGS_APPEARANCE_ROUTE },
  { id: 'connections', label: 'Connections', href: SETTINGS_CONNECTIONS_ROUTE },
  { id: 'ai', label: 'AI', href: SETTINGS_AI_ROUTE },
  { id: 'notifications', label: 'Notifications', href: SETTINGS_NOTIFICATIONS_ROUTE },
  { id: 'data', label: 'Data', href: SETTINGS_DATA_ROUTE },
] as const;

export type SettingsTabId = (typeof SETTINGS_TABS)[number]['id'];

export const ACCOUNT_LIMITS = {
  nameMaxLength: 80,
} as const;

// Typed to confirm deleting an account (deleting a band asks for the band's name instead).
export const DELETE_ACCOUNT_CONFIRM_WORD = 'DELETE';

// Roles in the order they're offered, from most to least access.
export const MEMBERSHIP_ROLES: readonly { id: MembershipRole; label: string; hint: string }[] = [
  { id: 'owner', label: 'Owner', hint: 'Everything, including members, invites, the AI budget, and deleting the band.' },
  { id: 'member', label: 'Member', hint: 'Can add and change everything in the band’s sections.' },
  { id: 'viewer', label: 'Viewer', hint: 'Can look at everything but can’t change anything.' },
];

// ---------------------------------------------------------------------------
// Invites (Settings → Band & members)
// ---------------------------------------------------------------------------

// Invite links: <app>/invite/<token>. Only a SHA-256 hash of the token is stored.
export const INVITE_ROUTE_PREFIX = '/invite';
export const INVITE_LIMITS = {
  expiresDays: 7,
  maxPending: 20, // Open invites per band
  tokenBytes: 32,
  emailMaxLength: 254,
} as const;

// Query param on the sign-in page: where to go after signing in (an invite link). Only paths
// on this site are accepted (see safeNextPath in src/lib/settings.ts).
export const SIGN_IN_NEXT_PARAM = 'next';

// ---------------------------------------------------------------------------
// AI preferences (Settings → AI)
// ---------------------------------------------------------------------------

// The band's default tone. `prompt` is the instruction added to every AI writing request.
export const AI_TONES: readonly { id: string; label: string; prompt: string }[] = [
  { id: 'friendly', label: 'Friendly', prompt: 'Warm, approachable, and easygoing.' },
  { id: 'professional', label: 'Professional', prompt: 'Polished and businesslike, without sounding stiff.' },
  { id: 'playful', label: 'Playful', prompt: 'Light, witty, and fun, with a little mischief.' },
  { id: 'bold', label: 'Bold', prompt: 'Confident and punchy: short sentences, strong verbs.' },
  { id: 'heartfelt', label: 'Heartfelt', prompt: 'Sincere and personal, close to the music and the people.' },
  { id: 'mysterious', label: 'Mysterious', prompt: 'Atmospheric and understated; hint rather than explain.' },
];

export const AI_PREFERENCE_LIMITS = {
  voiceNotesMaxLength: 600,
  budgetMin: 250_000, // Lowest monthly budget an owner can set (tokens)
  budgetStep: 250_000,
  usageMonths: 6, // Months shown in the usage history
} as const;

// ---------------------------------------------------------------------------
// Notifications (Settings → Notifications). Sent by src/server/notify/.
// ---------------------------------------------------------------------------

export const NOTIFICATION_CHANNELS = ['push', 'email'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

// `defaults` apply until a person changes them. `minRole` limits who can get the event.
export const NOTIFICATION_EVENTS = [
  {
    id: 'post_failed',
    defaults: { push: true, email: true },
    minRole: 'member',
  },
  {
    id: 'post_published',
    defaults: { push: false, email: false },
    minRole: 'member',
  },
  {
    id: 'follow_ups_due',
    defaults: { push: true, email: false },
    minRole: 'member',
  },
  {
    id: 'gig_reminder',
    defaults: { push: true, email: false },
    minRole: 'viewer',
  },
  {
    id: 'budget_low',
    defaults: { push: false, email: true },
    minRole: 'owner',
  },
  {
    id: 'member_joined',
    defaults: { push: true, email: false },
    minRole: 'owner',
  },
] as const satisfies readonly {
  id: string;
  defaults: Record<NotificationChannel, boolean>;
  minRole: MembershipRole;
}[];

export type NotificationEventId = (typeof NOTIFICATION_EVENTS)[number]['id'];

export const NOTIFY_LIMITS = {
  gigReminderDaysAhead: 1, // "Tomorrow" reminders for confirmed gigs
  digestBands: 500, // Bands checked per daily-digest run
  pushTtlSeconds: 60 * 60 * 24, // How long a push service keeps an undelivered notification
  emailTimeoutMs: 15_000,
  deviceLabelMaxLength: 60,
} as const;

// Email notifications go through Resend: NOTIFY_FROM_EMAIL (falls back to OUTREACH_FROM_EMAIL),
// with OUTREACH_RESEND_KEY or AUTH_RESEND_KEY. Invites use the same sender.
export const NOTIFY_EMAIL_API_URL = 'https://api.resend.com/emails';

// ---------------------------------------------------------------------------
// Data export (Settings → Data)
// ---------------------------------------------------------------------------

// GET /api/export?bandId=&file=<id>. JSON holds everything; CSVs are spreadsheet-friendly extracts.
export const EXPORT_ROUTE = '/api/export';
export const EXPORT_FILES = [
  { id: 'all', format: 'json' },
  { id: 'transactions', format: 'csv' },
  { id: 'contacts', format: 'csv' },
  { id: 'gigs', format: 'csv' },
  { id: 'tracks', format: 'csv' },
  { id: 'posts', format: 'csv' },
] as const;
export type ExportFileId = (typeof EXPORT_FILES)[number]['id'];
export const EXPORT_CONTENT_TYPES = {
  json: 'application/json; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
} as const;
// The JSON export's format version, so a future importer can read old files.
export const EXPORT_FORMAT_VERSION = 1;

// ---------------------------------------------------------------------------
// Welcome tour (shown once after sign-in; Settings → Account can show it again)
// ---------------------------------------------------------------------------

// Sections in tour order. Text lives in config/copy.ts (TOUR_COPY).
export const TOUR_SECTIONS: readonly NavSectionId[] = ['profile', 'manager', 'music', 'gigs', 'direct', 'social', 'finance', 'settings'];

// The tour's "Getting started" list: each item links to a section (or a Settings page).
// Ids match TourChecklist in src/server/settings/queries.ts.
export const TOUR_CHECKLIST: readonly { id: string; section?: NavSectionId; href?: string }[] = [
  { id: 'profile', section: 'profile' },
  { id: 'release', section: 'music' },
  { id: 'gig', section: 'gigs' },
  { id: 'connection', href: SETTINGS_CONNECTIONS_ROUTE },
  { id: 'bandmate', href: SETTINGS_BAND_ROUTE },
  { id: 'chat', section: 'manager' },
];
