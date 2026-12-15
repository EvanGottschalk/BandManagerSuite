import { NOTIFY_COPY } from '@config/copy';
import { SETTINGS_NOTIFICATIONS_ROUTE, type NotificationChannel, type NotificationEventId } from '@config/settings';
import { Prisma } from '@/generated/prisma/client';
import { resolveNotify } from '@/lib/settings';
import { prisma } from '@/server/db/client';
import { appUrl } from '@/server/social/oauth';
import { isAppEmailConfigured, sendAppEmail } from './email';
import { isPushConfigured, sendPush } from './push';

export type NotifyMessage = { title: string; body: string; url: string };

/**
 * Notifies a band's members about one event, by push and/or email, following each person's
 * settings (Settings → Notifications) and the event's minimum role. Each person gets an event
 * instance (`key`) at most once. Never throws: a notification must not break what triggered it.
 * Returns how many people were notified.
 */
export async function notifyBand(opts: {
  bandId: string;
  event: NotificationEventId;
  key: string;
  message: (bandName: string) => NotifyMessage;
  onlyUserIds?: readonly string[];
  exceptUserId?: string | null;
}): Promise<number> {
  try {
    const pushOn = isPushConfigured();
    const emailOn = isAppEmailConfigured();
    if (!pushOn && !emailOn) return 0;

    const memberships = await prisma.membership.findMany({
      where: { bandId: opts.bandId, ...(opts.onlyUserIds ? { userId: { in: [...opts.onlyUserIds] } } : {}) },
      include: {
        band: { select: { name: true } },
        user: { select: { id: true, email: true, pushDevices: true } },
      },
    });

    let sent = 0;
    for (const m of memberships) {
      if (m.userId === opts.exceptUserId) continue;
      const prefs = resolveNotify(m.notify, m.role)[opts.event];
      if (!prefs) continue; // Their role doesn't get this event
      const channels: NotificationChannel[] = [];
      if (prefs.push && pushOn && m.user.pushDevices.length > 0) channels.push('push');
      if (prefs.email && emailOn && m.user.email) channels.push('email');
      if (channels.length === 0) continue;

      // Claim it first: the unique index makes a repeat (a retried job) a no-op.
      try {
        await prisma.notificationLog.create({
          data: { userId: m.userId, bandId: opts.bandId, event: opts.event, key: opts.key, channels },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') continue;
        throw error;
      }

      const message = opts.message(m.band.name);
      const link = `${appUrl()}${message.url}`;
      if (channels.includes('push')) {
        for (const device of m.user.pushDevices) {
          const result = await sendPush(device, { ...message, tag: `${opts.event}:${opts.key}` });
          if (result === 'gone') await prisma.pushSubscription.deleteMany({ where: { id: device.id } });
          else if (result === 'ok') await prisma.pushSubscription.update({ where: { id: device.id }, data: { lastUsedAt: new Date() } });
        }
      }
      if (channels.includes('email') && m.user.email) {
        await sendAppEmail({
          to: m.user.email,
          subject: message.title,
          text: NOTIFY_COPY.emailBody(message.body, link, `${appUrl()}${SETTINGS_NOTIFICATIONS_ROUTE}`),
          idempotencyKey: `notify-${m.userId}-${opts.event}-${opts.key}`,
        });
      }
      sent += 1;
    }
    return sent;
  } catch (error) {
    console.error('[notify] failed', opts.event, error);
    return 0;
  }
}
