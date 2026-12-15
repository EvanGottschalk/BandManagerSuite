'use client';

import { ExternalLink, Plug, RefreshCw, Unplug } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { SOCIAL_CONNECTIONS_COPY } from '@config/copy';
import { SOCIAL_CONNECT_ROUTE, SOCIAL_CONNECTIONS_ROUTE } from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { platformInfo } from '@/lib/social/posts';
import { choosePageAction, disconnectAction, syncNowAction } from '@/server/social/actions';
import type { SocialConnectionView } from '@/server/social/connections';
import { PlatformDot } from './PlatformBadge';

type ErrorKey = keyof typeof SOCIAL_CONNECTIONS_COPY.errors;

type Props = {
  bandId: string;
  readOnly: boolean;
  connections: SocialConnectionView[];
  connected: string | null; // ?connected=<platform> after sign-in
  error: string | null; // ?error=<code>
  pages: { id: string; name: string }[] | null; // Facebook Pages to choose from (?pick=facebook)
};

/** Social → Connections: connect, sync, or disconnect each platform. */
export function ConnectionsView({ bandId, readOnly, connections, connected, error, pages }: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(() =>
    connected
      ? { tone: 'success', text: SOCIAL_CONNECTIONS_COPY.connected(platformInfo(connected).label) }
      : error
        ? { tone: 'danger', text: SOCIAL_CONNECTIONS_COPY.errors[(error in SOCIAL_CONNECTIONS_COPY.errors ? error : 'failed') as ErrorKey] }
        : null,
  );
  const [confirming, setConfirming] = useState<string | null>(null);
  const [pickOpen, setPickOpen] = useState(pages !== null);
  const [pending, startTransition] = useTransition();

  const connectHref = (platform: string) => `${SOCIAL_CONNECT_ROUTE}/${platform}?bandId=${encodeURIComponent(bandId)}`;

  function sync(platform: string) {
    setMsg(null);
    startTransition(async () => {
      const result = await syncNowAction(bandId, platform);
      setMsg(result.ok ? { tone: 'success', text: SOCIAL_CONNECTIONS_COPY.synced } : { tone: 'danger', text: result.error });
    });
  }

  function disconnect(platform: string) {
    setMsg(null);
    startTransition(async () => {
      const result = await disconnectAction(bandId, platform);
      setConfirming(null);
      setMsg(result.ok ? { tone: 'success', text: SOCIAL_CONNECTIONS_COPY.disconnected } : { tone: 'danger', text: result.error });
    });
  }

  function choosePage(pageId: string) {
    startTransition(async () => {
      const result = await choosePageAction(bandId, pageId);
      setPickOpen(false);
      setMsg(
        result.ok ? { tone: 'success', text: SOCIAL_CONNECTIONS_COPY.connected(platformInfo('facebook').label) } : { tone: 'danger', text: result.error },
      );
      router.replace(SOCIAL_CONNECTIONS_ROUTE);
    });
  }

  return (
    <div className="flex flex-col gap-5" aria-busy={pending || undefined}>
      <p className="max-w-3xl text-sm text-fg-muted">{SOCIAL_CONNECTIONS_COPY.intro}</p>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {readOnly && <Notice tone="info">{SOCIAL_CONNECTIONS_COPY.readOnly}</Notice>}

      <ul className="grid gap-4 md:grid-cols-2">
        {connections.map(({ platform, configured, connection }) => {
          const info = platformInfo(platform);
          return (
            <li key={platform}>
              <Card className="flex h-full flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <PlatformDot platform={platform} />
                    {info.label}
                  </h2>
                  {connection && !connection.needsReconnect && <Plug size={ICON_SIZE.button} className="text-green" aria-hidden />}
                </div>
                <p className="text-sm text-fg-muted">{SOCIAL_CONNECTIONS_COPY.what[platform]}</p>

                {connection ? (
                  <div className="flex flex-col gap-1.5 text-sm">
                    <span className="flex items-center gap-2 font-medium">
                      {connection.accountUrl ? (
                        <a href={connection.accountUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline">
                          {connection.accountName}
                          <ExternalLink size={ICON_SIZE.chip} />
                        </a>
                      ) : (
                        connection.accountName
                      )}
                    </span>
                    {connection.followers !== null && <span className="text-fg-muted">{SOCIAL_CONNECTIONS_COPY.followers(connection.followers)}</span>}
                    <span className="text-xs text-fg-subtle">
                      {SOCIAL_CONNECTIONS_COPY.lastSync}
                      {': '}
                      {connection.lastSyncedAt ? <LocalDateTime iso={connection.lastSyncedAt} /> : SOCIAL_CONNECTIONS_COPY.never}
                    </span>
                    {connection.lastSyncOk === false && connection.lastSyncDetail && (
                      <span className="text-xs text-danger">{connection.lastSyncDetail}</span>
                    )}
                    {connection.needsReconnect && <Notice tone="danger">{SOCIAL_CONNECTIONS_COPY.needsReconnect}</Notice>}
                  </div>
                ) : (
                  !configured && (
                    <Notice tone="info">
                      <span className="block font-medium">{SOCIAL_CONNECTIONS_COPY.notConfigured}</span>
                      {SOCIAL_CONNECTIONS_COPY.notConfiguredHint}
                    </Notice>
                  )
                )}

                {!readOnly && (
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    {(!connection || connection.needsReconnect) && configured && (
                      // A full page load: the platform's sign-in is another site.
                      <a href={connectHref(platform)} className={buttonClasses('primary', 'sm')}>
                        <Plug size={ICON_SIZE.button} />
                        {connection ? SOCIAL_CONNECTIONS_COPY.reconnect : SOCIAL_CONNECTIONS_COPY.connect}
                      </a>
                    )}
                    {connection && !connection.needsReconnect && (
                      <Button variant="secondary" size="sm" onClick={() => sync(platform)} disabled={pending}>
                        <RefreshCw size={ICON_SIZE.button} />
                        {SOCIAL_CONNECTIONS_COPY.syncNow}
                      </Button>
                    )}
                    {connection &&
                      (confirming === platform ? (
                        <>
                          <Button variant="danger" size="sm" onClick={() => disconnect(platform)} disabled={pending}>
                            {SOCIAL_CONNECTIONS_COPY.confirmDisconnect}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                            {SOCIAL_CONNECTIONS_COPY.cancel}
                          </Button>
                        </>
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => setConfirming(platform)}>
                          <Unplug size={ICON_SIZE.button} />
                          {SOCIAL_CONNECTIONS_COPY.disconnect}
                        </Button>
                      ))}
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      <Modal
        open={pickOpen}
        onOpenChange={(o) => {
          setPickOpen(o);
          if (!o) router.replace(SOCIAL_CONNECTIONS_ROUTE);
        }}
        title={SOCIAL_CONNECTIONS_COPY.pickPage}
        description={SOCIAL_CONNECTIONS_COPY.pickPageBody}
      >
        {pages && pages.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {pages.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 rounded-control border border-line px-3 py-2">
                <span className="truncate text-sm font-medium">{p.name}</span>
                <Button size="sm" onClick={() => choosePage(p.id)} disabled={pending}>
                  {SOCIAL_CONNECTIONS_COPY.usePage}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">{SOCIAL_CONNECTIONS_COPY.pickExpired}</p>
        )}
      </Modal>
    </div>
  );
}
