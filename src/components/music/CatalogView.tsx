'use client';

import { Disc3, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { FORM_COPY, MUSIC_COPY, RELEASE_COPY, TRACK_COPY } from '@config/copy';
import { MUSIC_TABS, RELEASE_FORM_LIMITS, RELEASE_ROUTE_PREFIX, RELEASE_TYPES } from '@config/music';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { formatNumber } from '@/lib/format';
import type { ReleaseSummary, TrackView } from '@/server/music/queries';
import { Artwork } from './Artwork';
import { ReleaseForm } from './MusicForms';
import { TrackList } from './TrackList';

const SPOTIFY_HREF = MUSIC_TABS.find((t) => t.id === 'spotify')!.href;
const typeLabel = (id: string) => RELEASE_TYPES.find((t) => t.id === id)?.label ?? id;

/** Catalog tab: release grid, tracks without a release, and the "New release" dialog. */
export function CatalogView({
  bandId,
  releases,
  looseTracks,
  spotifyLinked,
  readOnly,
}: {
  bandId: string;
  releases: ReleaseSummary[];
  looseTracks: TrackView[];
  spotifyLinked: boolean;
  readOnly: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const atLimit = releases.length >= RELEASE_FORM_LIMITS.maxReleases;
  const releaseOptions = releases.map((r) => ({ value: r.id, label: r.title }));

  const actions = !readOnly && (
    <>
      <Button onClick={() => setAdding(true)} disabled={atLimit}>
        <Plus size={ICON_SIZE.button} />
        {MUSIC_COPY.newRelease}
      </Button>
      {!spotifyLinked && (
        <Link href={SPOTIFY_HREF} className={buttonClasses('secondary')}>
          {MUSIC_COPY.linkSpotify}
        </Link>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-8">
      {readOnly && <Notice tone="info">{FORM_COPY.readOnly}</Notice>}

      {releases.length === 0 && looseTracks.length === 0 ? (
        <Card>
          <EmptyState icon={Disc3} title={MUSIC_COPY.emptyTitle} actions={actions}>
            <p>{MUSIC_COPY.emptyBody}</p>
          </EmptyState>
        </Card>
      ) : (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold italic tracking-tight">{MUSIC_COPY.releasesHeading}</h2>
            <div className="flex flex-wrap gap-3">{actions}</div>
          </div>
          {atLimit && !readOnly && <p className="text-xs text-fg-subtle">{MUSIC_COPY.limitReached}</p>}
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {releases.map((release) => (
              <li key={release.id}>
                <Link
                  href={`${RELEASE_ROUTE_PREFIX}/${release.id}`}
                  className="group flex flex-col gap-2 rounded-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-purple"
                >
                  <Artwork
                    src={release.artworkSrc}
                    title={release.title}
                    sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
                    className="transition-colors group-hover:border-purple/60"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-medium group-hover:text-purple">{release.title}</p>
                    <p className="truncate text-xs text-fg-subtle">
                      {[typeLabel(release.type), release.releaseDate?.slice(0, 4) ?? MUSIC_COPY.noDate, MUSIC_COPY.trackCount(release.trackCount)].join(' · ')}
                    </p>
                    {release.streams12m > 0 && (
                      <p className="text-xs text-fg-muted tabular-nums">{TRACK_COPY.total(formatNumber(release.streams12m))}</p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {looseTracks.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold italic tracking-tight">{MUSIC_COPY.looseTracksHeading}</h2>
            <p className="text-sm text-fg-muted">{MUSIC_COPY.looseTracksBody}</p>
          </div>
          <TrackList bandId={bandId} tracks={looseTracks} releaseId={null} releaseOptions={releaseOptions} readOnly={readOnly} />
        </section>
      )}

      {!readOnly && (
        <Modal open={adding} onOpenChange={setAdding} title={RELEASE_COPY.dialogAddTitle}>
          {adding && <ReleaseForm bandId={bandId} release={null} onDone={() => setAdding(false)} />}
        </Modal>
      )}
    </div>
  );
}
