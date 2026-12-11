'use client';

import { ExternalLink, RefreshCw, Search, UserRound } from 'lucide-react';
import Image from 'next/image';
import { useState, useTransition, type FormEvent } from 'react';
import { SPOTIFY_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { formatNumber } from '@/lib/format';
import {
  linkSpotifyArtistAction,
  searchSpotifyArtistsAction,
  syncSpotifyNowAction,
  unlinkSpotifyAction,
  type ArtistOption,
} from '@/server/integrations/spotify/actions';

export type SpotifyConnectionView = {
  name: string;
  url: string | null;
  imageUrl: string | null;
  lastSynced: string;
  failed: string | null;
};

function ArtistImage({ src }: { src: string | null }) {
  return (
    <div className="relative size-14 shrink-0 overflow-hidden rounded-full border border-line bg-surface-raised">
      {src ? (
        <Image src={src} alt="" fill unoptimized sizes="56px" className="object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-fg-subtle">
          <UserRound size={ICON_SIZE.nav} />
        </div>
      )}
    </div>
  );
}

/** Link a Spotify artist (search or paste a link), then sync or unlink. */
export function SpotifyPanel({
  bandId,
  configured,
  readOnly,
  connection,
}: {
  bandId: string;
  configured: boolean;
  readOnly: boolean;
  connection: SpotifyConnectionView | null;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ArtistOption[] | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState<'search' | 'link' | 'sync' | 'unlink' | null>(null);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [, startTransition] = useTransition();

  function act(kind: NonNullable<typeof busy>, work: () => Promise<void>) {
    setMessage(null);
    setBusy(kind);
    startTransition(async () => {
      try {
        await work();
      } finally {
        setBusy(null);
      }
    });
  }

  function search(event: FormEvent) {
    event.preventDefault();
    act('search', async () => {
      const result = await searchSpotifyArtistsAction(bandId, query);
      if (result.ok) setResults(result.artists);
      else setMessage({ tone: 'danger', text: result.error });
    });
  }

  function link(artistId: string) {
    act('link', async () => {
      const result = await linkSpotifyArtistAction(bandId, artistId);
      if (!result.ok) return setMessage({ tone: 'danger', text: result.error });
      setResults(null);
      setQuery('');
      if (result.syncError) setMessage({ tone: 'danger', text: result.syncError });
      else if (result.result) setMessage({ tone: 'success', text: SPOTIFY_COPY.syncResult(result.result) });
    });
  }

  function sync() {
    act('sync', async () => {
      const result = await syncSpotifyNowAction(bandId);
      if (!result.ok) setMessage({ tone: 'danger', text: result.error });
      else if (result.result) setMessage({ tone: 'success', text: SPOTIFY_COPY.syncResult(result.result) });
    });
  }

  function unlink() {
    act('unlink', async () => {
      const result = await unlinkSpotifyAction(bandId);
      if (!result.ok) setMessage({ tone: 'danger', text: result.error });
      setConfirmUnlink(false);
    });
  }

  return (
    <Card className="flex max-w-3xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold italic tracking-tight">{SPOTIFY_COPY.heading}</h2>
        <p className="text-sm text-fg-muted">{SPOTIFY_COPY.description}</p>
      </div>
      <Notice tone="info">{SPOTIFY_COPY.limitsNote}</Notice>

      {!configured && <Notice tone="danger">{SPOTIFY_COPY.notConfigured}</Notice>}
      {readOnly && <Notice tone="info">{SPOTIFY_COPY.readOnly}</Notice>}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {connection ? (
        <section className="flex flex-col gap-4" aria-busy={busy !== null || undefined}>
          <p className="text-xs font-medium tracking-wide text-fg-subtle uppercase">{SPOTIFY_COPY.linkedAs}</p>
          <div className="flex items-center gap-4">
            <ArtistImage src={connection.imageUrl} />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">{connection.name}</p>
              <p className="text-xs text-fg-subtle">{connection.lastSynced}</p>
            </div>
          </div>
          {connection.failed && (
            <Notice tone="danger">
              {SPOTIFY_COPY.syncFailed} {connection.failed}
            </Notice>
          )}
          <div className="flex flex-wrap gap-2">
            {connection.url && (
              <a href={connection.url} target="_blank" rel="noreferrer" className={buttonClasses('ghost', 'sm')}>
                <ExternalLink size={ICON_SIZE.button} />
                {SPOTIFY_COPY.open}
              </a>
            )}
            {!readOnly && configured && (
              <Button variant="secondary" size="sm" onClick={sync} disabled={busy !== null}>
                {busy === 'sync' ? (
                  <ThreeDotLoader label={SPOTIFY_COPY.syncing} />
                ) : (
                  <>
                    <RefreshCw size={ICON_SIZE.button} />
                    {SPOTIFY_COPY.syncNow}
                  </>
                )}
              </Button>
            )}
            {!readOnly &&
              (confirmUnlink ? (
                <Button variant="danger" size="sm" onClick={unlink} onBlur={() => setConfirmUnlink(false)} disabled={busy !== null} autoFocus>
                  {SPOTIFY_COPY.confirmUnlink}
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setConfirmUnlink(true)} disabled={busy !== null} title={SPOTIFY_COPY.unlinkHint}>
                  {SPOTIFY_COPY.unlink}
                </Button>
              ))}
          </div>
        </section>
      ) : (
        !readOnly &&
        configured && (
          <section className="flex flex-col gap-4">
            <form onSubmit={search} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <TextField
                label={SPOTIFY_COPY.searchLabel}
                placeholder={SPOTIFY_COPY.searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="flex-1"
              />
              <Button type="submit" disabled={busy !== null || !query.trim()} className="sm:min-w-28">
                {busy === 'search' ? (
                  <ThreeDotLoader className="text-on-purple" label={SPOTIFY_COPY.searching} />
                ) : (
                  <>
                    <Search size={ICON_SIZE.button} />
                    {SPOTIFY_COPY.search}
                  </>
                )}
              </Button>
            </form>

            {results && results.length === 0 && <p className="text-sm text-fg-muted">{SPOTIFY_COPY.noResults}</p>}
            {results && results.length > 0 && (
              <ul className="divide-y divide-line rounded-card border border-line" aria-busy={busy === 'link' || undefined}>
                {results.map((artist) => (
                  <li key={artist.id} className="flex items-center gap-4 px-4 py-3">
                    <ArtistImage src={artist.imageUrl} />
                    <div className="min-w-0 flex-1">
                      <a href={artist.url} target="_blank" rel="noreferrer" className="truncate font-medium hover:text-purple">
                        {artist.name}
                      </a>
                      {artist.followers !== null && (
                        <p className="text-xs text-fg-subtle">{SPOTIFY_COPY.followers(formatNumber(artist.followers))}</p>
                      )}
                    </div>
                    <Button size="sm" onClick={() => link(artist.id)} disabled={busy !== null}>
                      {busy === 'link' ? <ThreeDotLoader className="text-on-purple" label={SPOTIFY_COPY.linking} /> : SPOTIFY_COPY.link}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      )}
    </Card>
  );
}
