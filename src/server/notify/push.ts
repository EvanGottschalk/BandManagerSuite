import webpush from 'web-push';
import { NOTIFY_LIMITS } from '@config/settings';

// Web push (server side). Keys: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (a mailto: or
// https: address push services can contact). Generate a key pair with `npx web-push generate-vapid-keys`.

function vapid() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

export const isPushConfigured = () => vapid() !== null;

/** The public key browsers need to subscribe, or null when push isn't set up. */
export const vapidPublicKey = () => vapid()?.publicKey ?? null;

export type PushPayload = { title: string; body: string; url: string; tag?: string };
export type PushDevice = { endpoint: string; p256dh: string; auth: string };

/** Sends one notification. 'gone' means the browser unsubscribed: delete the device. */
export async function sendPush(device: PushDevice, payload: PushPayload): Promise<'ok' | 'gone' | 'failed'> {
  const keys = vapid();
  if (!keys) return 'failed';
  try {
    await webpush.sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(payload),
      { vapidDetails: keys, TTL: NOTIFY_LIMITS.pushTtlSeconds },
    );
    return 'ok';
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return 'gone';
    console.error('[notify] push failed', status ?? error);
    return 'failed';
  }
}
