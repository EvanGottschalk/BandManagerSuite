import { JOB_EVENTS, JOB_LIMITS, JOB_SCHEDULES, SPOTIFY_PLATFORM_ID } from '@config/integrations';
import { prisma } from '@/server/db/client';
import { isSpotifyConfigured } from '@/server/integrations/spotify/client';
import { syncSpotifyCatalog } from '@/server/integrations/spotify/sync';
import { isOutreachEmailConfigured } from '@/server/outreach/email';
import { notifyPostOutcome, runDailyDigest } from '@/server/notify/events';
import { findDueMessages, sendOutreachMessage } from '@/server/outreach/send';
import { syncSocialBand } from '@/server/social/connections';
import { advancePublish, findDuePosts } from '@/server/social/publish';
import { SOCIAL_PLATFORM_IDS } from '@config/social';
import { inngest } from './client';

// Every day: send one "sync this band" event per band linked to Spotify.
export const spotifyDailySync = inngest.createFunction(
  { id: 'spotify-daily-sync', triggers: [{ cron: JOB_SCHEDULES.spotifyDailySync }] },
  async ({ step }) => {
    if (!isSpotifyConfigured()) return { bands: 0 };
    const bandIds = await step.run('find-linked-bands', async () => {
      const connections = await prisma.platformConnection.findMany({
        where: { platform: SPOTIFY_PLATFORM_ID },
        select: { bandId: true },
      });
      return connections.map((c) => c.bandId);
    });
    if (bandIds.length > 0) {
      await step.sendEvent(
        'fan-out',
        bandIds.map((bandId) => ({ name: JOB_EVENTS.spotifySyncBand, data: { bandId } })),
      );
    }
    return { bands: bandIds.length };
  },
);

// One band's sync. A few at a time, so Spotify's rate limit isn't hit.
export const spotifySyncBand = inngest.createFunction(
  {
    id: 'spotify-sync-band',
    triggers: [{ event: JOB_EVENTS.spotifySyncBand }],
    concurrency: { limit: JOB_LIMITS.spotifySyncConcurrency },
    retries: JOB_LIMITS.spotifySyncRetries,
  },
  async ({ event, step }) => {
    const bandId = String((event.data as { bandId?: unknown }).bandId ?? '');
    if (!bandId) return null;
    return step.run('sync', () => syncSpotifyCatalog(bandId));
  },
);

// Every 10 minutes: send one "send this email" event per scheduled outreach email that is due.
export const outreachScheduledSends = inngest.createFunction(
  { id: 'outreach-scheduled-sends', triggers: [{ cron: JOB_SCHEDULES.outreachScheduledSends }] },
  async ({ step }) => {
    if (!isOutreachEmailConfigured()) return { due: 0 };
    const ids = await step.run('find-due', () => findDueMessages(JOB_LIMITS.outreachDueBatch));
    if (ids.length > 0) {
      await step.sendEvent(
        'fan-out',
        ids.map((messageId) => ({ name: JOB_EVENTS.outreachSendMessage, data: { messageId } })),
      );
    }
    return { due: ids.length };
  },
);

// One scheduled email. sendOutreachMessage re-checks everything (still scheduled, thread still
// open, contact not opted out, daily limit) and claims the message, so a repeat event is harmless.
export const outreachSendMessage = inngest.createFunction(
  {
    id: 'outreach-send-message',
    triggers: [{ event: JOB_EVENTS.outreachSendMessage }],
    concurrency: { limit: JOB_LIMITS.outreachSendConcurrency },
    retries: JOB_LIMITS.outreachSendRetries,
  },
  async ({ event, step }) => {
    const messageId = String((event.data as { messageId?: unknown }).messageId ?? '');
    if (!messageId) return null;
    return step.run('send', () => sendOutreachMessage(messageId, null, { scheduled: true }));
  },
);

// Every 5 minutes: one "publish this" event per scheduled post that is due, and per post waiting
// for its next publishing step (a video the platform is processing, or a retry).
export const socialScheduledPosts = inngest.createFunction(
  { id: 'social-scheduled-posts', triggers: [{ cron: JOB_SCHEDULES.socialScheduledPosts }] },
  async ({ step }) => {
    const ids = await step.run('find-due', () => findDuePosts(JOB_LIMITS.socialDueBatch));
    if (ids.length > 0) {
      await step.sendEvent(
        'fan-out',
        ids.map((postId) => ({ name: JOB_EVENTS.socialPublishPost, data: { postId } })),
      );
    }
    return { due: ids.length };
  },
);

// One publishing step for one post. advancePublish claims the post and re-checks everything, so a
// repeated event is harmless; it does its own retries (never Inngest's), so nothing posts twice.
export const socialPublishPost = inngest.createFunction(
  {
    id: 'social-publish-post',
    triggers: [{ event: JOB_EVENTS.socialPublishPost }],
    concurrency: { limit: JOB_LIMITS.socialPublishConcurrency },
    retries: JOB_LIMITS.socialPublishRetries,
  },
  async ({ event, step }) => {
    const postId = String((event.data as { postId?: unknown }).postId ?? '');
    if (!postId) return null;
    const run = await step.run('publish', () => advancePublish(postId, null, 'job'));
    if (run.status === 'posted' || run.status === 'failed') {
      const outcome = run.status;
      await step.run('notify', () => notifyPostOutcome(postId, outcome));
    }
    return run;
  },
);

// Every morning: follow-ups due today and tomorrow's confirmed gigs, to whoever wants to know.
export const notifyDailyDigest = inngest.createFunction(
  { id: 'notify-daily-digest', triggers: [{ cron: JOB_SCHEDULES.notifyDailyDigest }] },
  async ({ step }) => step.run('digest', () => runDailyDigest()),
);

// Every day: one "sync this band" event per band with a connected social account.
export const socialDailySync = inngest.createFunction(
  { id: 'social-daily-sync', triggers: [{ cron: JOB_SCHEDULES.socialDailySync }] },
  async ({ step }) => {
    const bandIds = await step.run('find-connected-bands', async () => {
      const rows = await prisma.platformConnection.findMany({
        where: { platform: { in: [...SOCIAL_PLATFORM_IDS] }, needsReconnect: false },
        distinct: ['bandId'],
        select: { bandId: true },
      });
      return rows.map((r) => r.bandId);
    });
    if (bandIds.length > 0) {
      await step.sendEvent(
        'fan-out',
        bandIds.map((bandId) => ({ name: JOB_EVENTS.socialSyncBand, data: { bandId } })),
      );
    }
    return { bands: bandIds.length };
  },
);

// One band's followers and post numbers (also renews Instagram tokens before they expire).
export const socialSyncBand = inngest.createFunction(
  {
    id: 'social-sync-band',
    triggers: [{ event: JOB_EVENTS.socialSyncBand }],
    concurrency: { limit: JOB_LIMITS.socialSyncConcurrency },
    retries: JOB_LIMITS.socialSyncRetries,
  },
  async ({ event, step }) => {
    const bandId = String((event.data as { bandId?: unknown }).bandId ?? '');
    if (!bandId) return null;
    return step.run('sync', () => syncSocialBand(bandId));
  },
);

export const JOB_FUNCTIONS = [
  spotifyDailySync,
  spotifySyncBand,
  outreachScheduledSends,
  outreachSendMessage,
  socialScheduledPosts,
  socialPublishPost,
  socialDailySync,
  socialSyncBand,
  notifyDailyDigest,
];
