import { MAILTO_PREFIX } from '@config/contacts';
import {
  CAMPAIGN_GOALS,
  CAMPAIGNS_PARAMS,
  DIRECT_ROUTE_PREFIX,
  FOLLOW_UP_RULES,
  NEW_CAMPAIGN_SEPARATOR,
  OUTREACH_STAGES,
} from '@config/outreach';
import type { CampaignGoal, OutreachMessageKind, OutreachStage } from '@/generated/prisma/enums';

// Pure Direct Promotion helpers: stages, follow-up dates, list fields, and pipeline numbers.
// Shared by pages, server code, AI tools, and tests.

export function stageInfo(id: OutreachStage) {
  return OUTREACH_STAGES.find((s) => s.id === id) ?? OUTREACH_STAGES[0]!;
}

export function goalInfo(id: CampaignGoal) {
  return CAMPAIGN_GOALS.find((g) => g.id === id) ?? CAMPAIGN_GOALS[CAMPAIGN_GOALS.length - 1]!;
}

/** YYYY-MM-DD plus `days` (UTC). */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Where a thread moves when an email goes out. Later stages (replied, won, lost) stay put. */
export function stageAfterSend(current: OutreachStage, kind: OutreachMessageKind): OutreachStage {
  if (kind === 'pitch') return current === 'to_pitch' ? 'pitched' : current;
  if (kind === 'follow_up') return current === 'to_pitch' || current === 'pitched' ? 'followed_up' : current;
  return current;
}

/**
 * The follow-up reminder after an email goes out on `sentDay`: a week after a pitch, longer
 * after a follow-up, and none once `followUpsSent` (including this one) reaches the maximum.
 */
export function nextFollowUp(kind: OutreachMessageKind, followUpsSent: number, sentDay: string): string | null {
  if (kind === 'pitch') return addDays(sentDay, FOLLOW_UP_RULES.daysAfterPitch);
  if (kind === 'follow_up') {
    return followUpsSent >= FOLLOW_UP_RULES.maxFollowUps ? null : addDays(sentDay, FOLLOW_UP_RULES.daysAfterFollowUp);
  }
  return null;
}

export type FollowUpState = 'overdue' | 'today' | 'soon' | 'later';

/** How urgent a follow-up reminder is. */
export function followUpState(followUpOn: string | null, today: string): FollowUpState | null {
  if (!followUpOn) return null;
  if (followUpOn < today) return 'overdue';
  if (followUpOn === today) return 'today';
  return followUpOn <= addDays(today, FOLLOW_UP_RULES.dueSoonDays) ? 'soon' : 'later';
}

/** "indie, Shoegaze, indie" → ["indie", "Shoegaze"]: trimmed, de-duplicated (any case), capped. */
export function splitList(text: string, separator: string, max: number, maxLength: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(separator)) {
    const item = raw.trim().slice(0, maxLength).trim();
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** A mailto: link with the subject and body filled in. */
export function buildMailto(email: string, subject: string, body: string): string {
  return `${MAILTO_PREFIX}${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Campaigns page with the new-campaign dialog open and linked to a release or gig. */
export function newCampaignHref(kind: 'release' | 'gig', id: string): string {
  return `${DIRECT_ROUTE_PREFIX}?${new URLSearchParams({ [CAMPAIGNS_PARAMS.new]: `${kind}${NEW_CAMPAIGN_SEPARATOR}${id}` })}`;
}

export type StageCounts = Record<OutreachStage, number>;

export function emptyStageCounts(): StageCounts {
  return Object.fromEntries(OUTREACH_STAGES.map((s) => [s.id, 0])) as StageCounts;
}

/** Counts per stage, plus how many were contacted and how many answered. */
export function pipelineNumbers(counts: StageCounts) {
  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  const contacted = total - counts.to_pitch;
  const answered = counts.replied + counts.won;
  return {
    total,
    contacted,
    answered,
    won: counts.won,
    // Share of contacted people who wrote back or said yes, 0–100 (null before anyone is contacted).
    replyRate: contacted > 0 ? Math.round((answered / contacted) * 100) : null,
  };
}
