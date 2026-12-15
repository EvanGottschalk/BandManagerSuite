// Pure helpers for Settings (Phase 8): sign-in redirects, roles, invites, notification settings,
// AI preferences, account deletion, and CSV export. No database access: easy to unit test.
import { AI_MONTHLY_TOKEN_BUDGET_PER_BAND } from '@config/ai';
import {
  AI_PREFERENCE_LIMITS,
  AI_TONES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENTS,
  NOTIFY_LIMITS,
  type NotificationChannel,
  type NotificationEventId,
} from '@config/settings';
import type { MembershipRole } from '@/generated/prisma/enums';

const ROLE_RANK: Record<MembershipRole, number> = { viewer: 0, member: 1, owner: 2 };
const atLeast = (role: MembershipRole, min: MembershipRole) => ROLE_RANK[role] >= ROLE_RANK[min];

/**
 * A path on this site to go to after signing in, or null. Rejects anything that could leave
 * the site: absolute URLs, protocol-relative "//host", and backslash tricks.
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const path = value.trim();
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  if (/[\u0000-\u001f]/.test(path)) return null; // Control characters (header splitting)
  return path;
}

// --- Members and roles ------------------------------------------------------------------------

export type MemberRole = { userId: string; role: MembershipRole };

/** Whether a band still has an owner after `userId` gets `role` (or leaves, when role is null). */
export function keepsAnOwner(members: readonly MemberRole[], userId: string, role: MembershipRole | null): boolean {
  return members.some((m) => (m.userId === userId ? role === 'owner' : m.role === 'owner'));
}

export type InviteState = 'valid' | 'expired' | 'used' | 'revoked';

export function inviteState(
  invite: { expiresAt: Date; acceptedAt: Date | null; revokedAt: Date | null },
  now: Date = new Date(),
): InviteState {
  if (invite.revokedAt) return 'revoked';
  if (invite.acceptedAt) return 'used';
  if (invite.expiresAt <= now) return 'expired';
  return 'valid';
}

// --- Account deletion -------------------------------------------------------------------------

export type AccountBand = { bandId: string; bandName: string; role: MembershipRole; members: number; owners: number };

/**
 * What deleting an account does to each band: bands where the person is the only member are
 * deleted with it; a band where they're the only owner but others remain blocks the deletion
 * (someone else must be made owner first).
 */
export function accountDeletionPlan(bands: readonly AccountBand[]): { deleteBands: AccountBand[]; blockers: AccountBand[] } {
  const deleteBands = bands.filter((b) => b.members <= 1);
  const blockers = bands.filter((b) => b.members > 1 && b.role === 'owner' && b.owners <= 1);
  return { deleteBands, blockers };
}

// --- Notifications ----------------------------------------------------------------------------

export type ChannelPrefs = Record<NotificationChannel, boolean>;
export type NotifyPrefs = Partial<Record<NotificationEventId, ChannelPrefs>>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Events this role can receive. */
export function eventsForRole(role: MembershipRole) {
  return NOTIFICATION_EVENTS.filter((e) => atLeast(role, e.minRole));
}

/** A person's settings for every event their role can receive (stored choices over defaults). */
export function resolveNotify(stored: unknown, role: MembershipRole): NotifyPrefs {
  const saved = isRecord(stored) ? stored : {};
  const out: NotifyPrefs = {};
  for (const event of eventsForRole(role)) {
    const s = isRecord(saved[event.id]) ? (saved[event.id] as Record<string, unknown>) : {};
    out[event.id] = Object.fromEntries(
      NOTIFICATION_CHANNELS.map((c) => [c, typeof s[c] === 'boolean' ? s[c] : event.defaults[c]]),
    ) as ChannelPrefs;
  }
  return out;
}

/** Stored settings with one channel of one event changed. Unknown events are rejected (null). */
export function setNotify(stored: unknown, event: string, channel: string, on: boolean): Record<string, ChannelPrefs> | null {
  const known = NOTIFICATION_EVENTS.find((e) => e.id === event);
  if (!known || !(NOTIFICATION_CHANNELS as readonly string[]).includes(channel)) return null;
  const saved = isRecord(stored) ? stored : {};
  const out: Record<string, ChannelPrefs> = {};
  for (const e of NOTIFICATION_EVENTS) {
    const s = isRecord(saved[e.id]) ? (saved[e.id] as Record<string, unknown>) : null;
    if (s) {
      out[e.id] = Object.fromEntries(
        NOTIFICATION_CHANNELS.map((c) => [c, typeof s[c] === 'boolean' ? s[c] : e.defaults[c]]),
      ) as ChannelPrefs;
    }
  }
  out[event] = { ...(out[event] ?? { ...known.defaults }), [channel]: on } as ChannelPrefs;
  return out;
}

/** "Chrome on Android" from a user agent, for the device list. */
export function deviceLabel(userAgent: string | null | undefined): string | null {
  if (!userAgent) return null;
  const ua = userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : null;
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : null;
  const label = [browser, os].filter(Boolean).join(' · ');
  return label ? label.slice(0, NOTIFY_LIMITS.deviceLabelMaxLength) : null;
}

// --- AI preferences ---------------------------------------------------------------------------

/** The band's writing voice as one line for prompts, or null when nothing is set. */
export function bandVoice(aiTone: string | null | undefined, aiVoiceNotes: string | null | undefined): string | null {
  const tone = AI_TONES.find((t) => t.id === aiTone);
  const notes = aiVoiceNotes?.trim().slice(0, AI_PREFERENCE_LIMITS.voiceNotesMaxLength);
  const parts = [tone ? `${tone.label}: ${tone.prompt}` : null, notes || null].filter(Boolean);
  return parts.length ? parts.join(' ') : null;
}

/** The band's monthly token budget: its own setting within the allowed range, else the default. */
export function effectiveBudget(aiMonthlyBudget: number | null | undefined): number {
  if (aiMonthlyBudget === null || aiMonthlyBudget === undefined || !Number.isFinite(aiMonthlyBudget)) {
    return AI_MONTHLY_TOKEN_BUDGET_PER_BAND;
  }
  return Math.min(AI_MONTHLY_TOKEN_BUDGET_PER_BAND, Math.max(AI_PREFERENCE_LIMITS.budgetMin, Math.round(aiMonthlyBudget)));
}

// --- CSV --------------------------------------------------------------------------------------

export type CsvValue = string | number | boolean | Date | null | undefined;

/**
 * One CSV cell. Quotes when needed, and defuses spreadsheet formulas: a text cell starting with
 * = + - @ (or a tab/return) gets a leading apostrophe so Excel and Sheets show it as text.
 */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A CSV file (with header row) from rows and column definitions. Lines end in CRLF (RFC 4180). */
export function toCsv<T>(rows: readonly T[], columns: readonly { header: string; value: (row: T) => CsvValue }[]): string {
  const lines = [columns.map((c) => csvCell(c.header)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(c.value(row))).join(','));
  return `${lines.join('\r\n')}\r\n`;
}
