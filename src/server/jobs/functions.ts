import { JOB_EVENTS, JOB_LIMITS, JOB_SCHEDULES, SPOTIFY_PLATFORM_ID } from '@config/integrations';
import { prisma } from '@/server/db/client';
import { isSpotifyConfigured } from '@/server/integrations/spotify/client';
import { syncSpotifyCatalog } from '@/server/integrations/spotify/sync';
import { isOutreachEmailConfigured } from '@/server/outreach/email';
import { findDueMessages, sendOutreachMessage } from '@/server/outreach/send';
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

export const JOB_FUNCTIONS = [spotifyDailySync, spotifySyncBand, outreachScheduledSends, outreachSendMessage];
