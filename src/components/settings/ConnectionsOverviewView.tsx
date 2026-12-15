'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type ReactNode } from 'react';
import { PROFILE_TABS } from '@config/band_profile';
import { SETTINGS_CONNECTIONS_COPY as C } from '@config/copy';
import { MUSIC_TABS } from '@config/music';
import { SOCIAL_CONNECTIONS_ROUTE } from '@config/social';
import { PlatformDot } from '@/components/social/PlatformBadge';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { buttonClasses, Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ToneChip, type ChipTone } from '@/components/ui/ToneChip';
import { platformInfo } from '@/lib/social/posts';
import { disconnectAction, syncNowAction } from '@/server/social/actions';
import type { ConnectionsOverview } from '@/server/settings/queries';
import { ConfirmButton } from './ConfirmButton';
import { SettingsCard } from './SettingsCard';

// Where each connection is managed (the section that uses it).
const SPOTIFY_HREF = MUSIC_TABS.find((t) => t.id === 'spotify')!.href;
const PROFILE_HREF = PROFILE_TABS[0].href;

type Status = { tone: ChipTone; label: string };

/** Settings → Connections: Spotify, the social accounts, and email, each with its status. */
export function ConnectionsOverviewView({ bandId, readOnly, overview }: { bandId: string; readOnly: boolean; overview: ConnectionsOverview }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, success?: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setMessage({ tone: 'danger', text: result.error });
      else {
        if (success) setMessage({ tone: 'success', text: success });
        router.refresh();
      }
    });
  }

  const spotifyStatus: Status = !overview.spotify.configured
    ? { tone: 'muted', label: C.status.notSetUp }
    : overview.spotify.accountName
      ? { tone: 'positive', label: C.status.connected }
      : { tone: 'muted', label: C.status.notConnected };

  return (
    <>
      <p className="-mt-2 text-fg-muted">{C.intro}</p>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <SettingsCard title={C.musicTitle}>
        <Row
          name={C.spotify}
          status={spotifyStatus}
          detail={
            overview.spotify.accountName
              ? [overview.spotify.accountName, overview.spotify.lastSyncedAt && <LocalDateTime key="t" iso={overview.spotify.lastSyncedAt} format={C.lastSynced} />]
              : [!overview.spotify.configured ? C.notSetUpHint : C.spotifyHint]
          }
          actions={
            <Link href={SPOTIFY_HREF} className={buttonClasses('secondary', 'sm')}>
              {overview.spotify.accountName ? C.manage : C.connect}
            </Link>
          }
        />
      </SettingsCard>

      <SettingsCard title={C.socialTitle}>
        <ul className="flex flex-col divide-y divide-line">
          {overview.social.map((s) => {
            const info = platformInfo(s.platform);
            const conn = s.connection;
            const status: Status = conn
              ? conn.needsReconnect
                ? { tone: 'danger', label: C.status.reconnect }
                : { tone: 'positive', label: C.status.connected }
              : s.configured
                ? { tone: 'muted', label: C.status.notConnected }
                : { tone: 'muted', label: C.status.notSetUp };
            return (
              <li key={s.platform} className="py-3 first:pt-0 last:pb-0">
                <Row
                  name={
                    <span className="flex items-center gap-2">
                      <PlatformDot platform={s.platform} />
                      {info.label}
                    </span>
                  }
                  status={status}
                  detail={
                    conn
                      ? [conn.accountName, conn.lastSyncedAt && <LocalDateTime key="t" iso={conn.lastSyncedAt} format={C.lastSynced} />]
                      : [s.configured ? null : C.notSetUpHint]
                  }
                  actions={
                    <>
                      {conn && !readOnly && !conn.needsReconnect && (
                        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => syncNowAction(bandId, s.platform), C.synced)}>
                          {pending ? C.syncing : C.syncNow}
                        </Button>
                      )}
                      {conn && !readOnly && (
                        <ConfirmButton
                          label={C.disconnect}
                          question={C.confirmDisconnect}
                          confirmLabel={C.confirmDisconnectButton}
                          cancelLabel={C.cancel}
                          disabled={pending}
                          onConfirm={() => run(() => disconnectAction(bandId, s.platform))}
                        />
                      )}
                      <Link href={SOCIAL_CONNECTIONS_ROUTE} className={buttonClasses('secondary', 'sm')}>
                        {conn ? C.manage : C.connect}
                      </Link>
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      </SettingsCard>

      <SettingsCard title={C.emailTitle}>
        <Row
          name={C.emailSending}
          status={overview.email.configured ? { tone: 'positive', label: C.status.on } : { tone: 'muted', label: C.status.notSetUp }}
          detail={[overview.email.configured ? C.emailHint : C.notSetUpHint, overview.email.configured && !overview.email.replyToSet ? C.replyToMissing : null]}
          actions={
            overview.email.configured && !overview.email.replyToSet ? (
              <Link href={PROFILE_HREF} className={buttonClasses('secondary', 'sm')}>
                {C.manage}
              </Link>
            ) : null
          }
        />
      </SettingsCard>
    </>
  );
}

function Row({ name, status, detail, actions }: { name: ReactNode; status: Status; detail: ReactNode[]; actions: ReactNode }) {
  const lines = detail.filter(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 font-medium">
          {name}
          <ToneChip tone={status.tone} label={status.label} />
        </div>
        {lines.map((line, i) => (
          <p key={i} className="mt-0.5 truncate text-sm text-fg-muted">
            {line}
          </p>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}
