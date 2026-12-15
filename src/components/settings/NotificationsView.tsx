'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { NOTIFICATIONS_COPY as C, SETTINGS_COPY, SETTINGS_ERROR_COPY } from '@config/copy';
import { NOTIFICATION_CHANNELS, NOTIFICATION_EVENTS, type NotificationChannel } from '@config/settings';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ToneChip } from '@/components/ui/ToneChip';
import { currentPushSubscription, pushSupport, subscribePush, unsubscribePush, type PushSupport } from '@/lib/client/pwa';
import { useHydrated } from '@/lib/client/useHydrated';
import { formatDay } from '@/lib/format';
import type { ChannelPrefs } from '@/lib/settings';
import { removePushDeviceAction, savePushDeviceAction, setNotifyAction, testPushAction } from '@/server/settings/actions';
import type { NotificationSettings } from '@/server/settings/queries';
import { SettingsCard } from './SettingsCard';

type Message = { tone: 'success' | 'danger' | 'info'; text: string } | null;

/** Settings → Notifications. */
export function NotificationsView({ bandId, bandName, settings }: { bandId: string; bandName: string; settings: NotificationSettings }) {
  return (
    <>
      <DeviceCard settings={settings} />
      <EventsCard bandId={bandId} bandName={bandName} settings={settings} />
    </>
  );
}

function DeviceCard({ settings }: { settings: NotificationSettings }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [support, setSupport] = useState<PushSupport>('unsupported');
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Message>(null);

  // Read this browser's permission and subscription (only knowable in the browser).
  useEffect(() => {
    let live = true;
    void currentPushSubscription().then((sub) => {
      if (!live) return;
      setSupport(pushSupport());
      setEndpoint(sub?.endpoint ?? null);
    });
    return () => {
      live = false;
    };
  }, []);

  const subscribedHere = endpoint !== null && settings.devices.some((d) => d.endpoint === endpoint);

  function turnOn() {
    setMessage(null);
    startTransition(async () => {
      const sub = await subscribePush(settings.vapidKey!).catch(() => null);
      setSupport(pushSupport());
      if (!sub) {
        setMessage({ tone: 'danger', text: pushSupport() === 'denied' ? C.pushBlocked : SETTINGS_ERROR_COPY.pushSubscribe });
        return;
      }
      const result = await savePushDeviceAction(sub);
      if (!result.ok) setMessage({ tone: 'danger', text: result.error });
      else {
        setEndpoint(sub.endpoint ?? null);
        router.refresh();
      }
    });
  }

  function turnOff() {
    setMessage(null);
    startTransition(async () => {
      const old = await unsubscribePush();
      if (old) await removePushDeviceAction({ endpoint: old });
      setEndpoint(null);
      router.refresh();
    });
  }

  function test() {
    setMessage(null);
    startTransition(async () => {
      const result = await testPushAction();
      setMessage(result.ok ? { tone: 'success', text: C.testSent } : { tone: 'danger', text: result.error });
    });
  }

  function forget(id: string, deviceEndpoint: string) {
    startTransition(async () => {
      if (deviceEndpoint === endpoint) await unsubscribePush();
      await removePushDeviceAction({ id });
      if (deviceEndpoint === endpoint) setEndpoint(null);
      router.refresh();
    });
  }

  let body;
  if (!settings.pushConfigured) body = <Notice tone="info">{C.pushNotConfigured}</Notice>;
  else if (!hydrated) body = null;
  else if (support === 'unsupported') body = <Notice tone="info">{C.pushUnsupported}</Notice>;
  else if (support === 'denied') body = <Notice tone="danger">{C.pushBlocked}</Notice>;
  else {
    body = (
      <div className="flex flex-wrap items-center gap-3">
        <ToneChip tone={subscribedHere ? 'positive' : 'muted'} label={subscribedHere ? C.pushOn : C.pushOff} />
        {subscribedHere ? (
          <>
            <Button size="sm" variant="secondary" onClick={test} disabled={pending}>
              {C.test}
            </Button>
            <Button size="sm" variant="ghost" onClick={turnOff} disabled={pending}>
              {pending ? C.working : C.turnOff}
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={turnOn} disabled={pending || !settings.vapidKey}>
            {pending ? C.working : C.turnOn}
          </Button>
        )}
      </div>
    );
  }

  return (
    <SettingsCard title={C.deviceTitle} description={C.deviceBody}>
      {body}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {settings.pushConfigured && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{C.devicesTitle}</h3>
          {settings.devices.length === 0 ? (
            <p className="text-sm text-fg-muted">{C.devicesEmpty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {settings.devices.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {d.device ?? C.deviceUnknown}
                      {hydrated && d.endpoint === endpoint && <ToneChip tone="accent" label={SETTINGS_COPY.you} />}
                    </p>
                    <p className="text-xs text-fg-subtle">{C.deviceAdded(formatDay(new Date(d.createdAt)))}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => forget(d.id, d.endpoint)} disabled={pending}>
                    {C.forget}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </SettingsCard>
  );
}

function EventsCard({ bandId, bandName, settings }: { bandId: string; bandName: string; settings: NotificationSettings }) {
  const [prefs, setPrefs] = useState(settings.prefs);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const events = NOTIFICATION_EVENTS.filter((e) => prefs[e.id]);
  const channelOn: Record<NotificationChannel, boolean> = { push: settings.pushConfigured, email: settings.emailConfigured && Boolean(settings.email) };

  function toggle(event: (typeof events)[number]['id'], channel: NotificationChannel, on: boolean) {
    setError(null);
    const before = prefs;
    setPrefs({ ...prefs, [event]: { ...(prefs[event] as ChannelPrefs), [channel]: on } });
    startTransition(async () => {
      const result = await setNotifyAction(bandId, event, channel, on);
      if (!result.ok) {
        setPrefs(before);
        setError(result.error);
      }
    });
  }

  return (
    <SettingsCard title={C.eventsTitle} description={C.eventsBody(bandName)}>
      {!settings.emailConfigured && <Notice tone="info">{C.emailNotConfigured}</Notice>}
      {settings.emailConfigured && !settings.email && <Notice tone="info">{C.noEmail}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-fg-subtle">
            <th scope="col" className="sr-only">
              {C.eventsTitle}
            </th>
            {NOTIFICATION_CHANNELS.map((c) => (
              <th key={c} scope="col" className="w-20 py-1 text-center font-medium">
                {C.channelLabels[c]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const copy = C.events[event.id]!;
            const current = prefs[event.id]!;
            return (
              <tr key={event.id} className="border-t border-line">
                <th scope="row" className="py-3 pr-3 text-left font-normal">
                  <span className="block font-medium">{copy.label}</span>
                  <span className="block text-fg-muted">{copy.hint}</span>
                </th>
                {NOTIFICATION_CHANNELS.map((channel) => (
                  <td key={channel} className="py-3 text-center">
                    <input
                      type="checkbox"
                      className="size-5 cursor-pointer accent-(--bms-purple) disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={C.toggleLabel(copy.label, C.channelLabels[channel]!)}
                      checked={current[channel] && channelOn[channel]}
                      disabled={!channelOn[channel]}
                      onChange={(e) => toggle(event.id, channel, e.target.checked)}
                    />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </SettingsCard>
  );
}
