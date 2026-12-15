import { NOTIFY_COPY } from '@config/copy';
import { GIG_ROUTE_PREFIX } from '@config/gigs';
import { DIRECT_TABS, OUTREACH_STAGES } from '@config/outreach';
import { NOTIFY_LIMITS, SETTINGS_AI_ROUTE, SETTINGS_BAND_ROUTE } from '@config/settings';
import { SOCIAL_ROUTE_PREFIX } from '@config/social';
import { addDays } from '@/lib/outreach/outreach';
import { gigName, todayString } from '@/lib/gigs/gigs';
import { platformInfo } from '@/lib/social/posts';
import { prisma } from '@/server/db/client';
import { notifyBand } from './send';

// The events the app notifies about (config/settings.ts NOTIFICATION_EVENTS), and when.

const FOLLOW_UPS_HREF = DIRECT_TABS.find((t) => t.id === 'follow_ups')!.href;
const OPEN_STAGES = OUTREACH_STAGES.filter((s) => s.open).map((s) => s.id);
const postHref = (id: string) => `${SOCIAL_ROUTE_PREFIX}/posts/${id}`;

/** After the scheduler publishes (or fails to publish) a post. */
export async function notifyPostOutcome(postId: string, outcome: 'posted' | 'failed'): Promise<void> {
  const post = await prisma.socialPost.findUnique({
    where: { id: postId },
    select: { id: true, bandId: true, platform: true, updatedAt: true, error: true },
  });
  if (!post) return;
  const platform = platformInfo(post.platform).label;
  if (outcome === 'failed') {
    await notifyBand({
      bandId: post.bandId,
      event: 'post_failed',
      key: `${post.id}:${post.updatedAt.toISOString()}`, // A later failure of the same post notifies again
      message: (band) => ({ title: NOTIFY_COPY.postFailedTitle(band, platform), body: NOTIFY_COPY.postFailedBody, url: postHref(post.id) }),
    });
  } else {
    await notifyBand({
      bandId: post.bandId,
      event: 'post_published',
      key: post.id,
      message: (band) => ({ title: NOTIFY_COPY.postPublishedTitle(band, platform), body: NOTIFY_COPY.postPublishedBody, url: postHref(post.id) }),
    });
  }
}

/** Once a month, when the AI allowance passes the warning line. */
export async function notifyBudgetLow(bandId: string, status: { ratio: number }, now: Date = new Date()): Promise<void> {
  const key = now.toISOString().slice(0, 7); // YYYY-MM
  const percent = Math.min(100, Math.round(status.ratio * 100));
  await notifyBand({
    bandId,
    event: 'budget_low',
    key,
    message: (band) => ({ title: NOTIFY_COPY.budgetLowTitle(band), body: NOTIFY_COPY.budgetLowBody(percent), url: SETTINGS_AI_ROUTE }),
  });
}

/** When someone joins with an invite link (tells the owners, not the new member). */
export async function notifyMemberJoined(bandId: string, membershipId: string, newUserId: string, name: string): Promise<void> {
  await notifyBand({
    bandId,
    event: 'member_joined',
    key: membershipId,
    exceptUserId: newUserId,
    message: (band) => ({ title: NOTIFY_COPY.memberJoinedTitle(band), body: NOTIFY_COPY.memberJoinedBody(name), url: SETTINGS_BAND_ROUTE }),
  });
}

/**
 * The daily round: outreach follow-ups that are due today, and confirmed gigs coming up
 * (NOTIFY_LIMITS.gigReminderDaysAhead days from now). Returns how many notices went out.
 */
export async function runDailyDigest(now: Date = new Date()): Promise<{ followUps: number; gigs: number }> {
  const today = todayString(now);
  const dueBy = new Date(`${today}T00:00:00Z`);
  const gigDay = new Date(`${addDays(today, NOTIFY_LIMITS.gigReminderDaysAhead)}T00:00:00Z`);

  const [due, gigs] = await Promise.all([
    prisma.outreachThread.groupBy({
      by: ['bandId'],
      where: { followUpOn: { lte: dueBy }, stage: { in: OPEN_STAGES }, campaign: { archived: false } },
      _count: true,
      take: NOTIFY_LIMITS.digestBands,
      orderBy: { bandId: 'asc' },
    }),
    prisma.gig.findMany({
      where: { status: 'confirmed', date: gigDay },
      take: NOTIFY_LIMITS.digestBands,
      select: { id: true, bandId: true, title: true, doors: true, setTime: true, venue: { select: { name: true, city: true } } },
    }),
  ]);

  let followUps = 0;
  for (const row of due) {
    followUps += await notifyBand({
      bandId: row.bandId,
      event: 'follow_ups_due',
      key: today,
      message: (band) => ({ title: NOTIFY_COPY.followUpsTitle(band), body: NOTIFY_COPY.followUpsBody(row._count), url: FOLLOW_UPS_HREF }),
    });
  }

  let gigCount = 0;
  for (const gig of gigs) {
    const name = gigName({ title: gig.title, venueName: gig.venue?.name ?? null });
    gigCount += await notifyBand({
      bandId: gig.bandId,
      event: 'gig_reminder',
      key: `${gig.id}:${today}`,
      message: (band) => ({
        title: NOTIFY_COPY.gigTitle(band, name),
        body: NOTIFY_COPY.gigBody(gig.venue?.city ?? null, gig.doors, gig.setTime),
        url: `${GIG_ROUTE_PREFIX}/${gig.id}`,
      }),
    });
  }
  return { followUps, gigs: gigCount };
}
