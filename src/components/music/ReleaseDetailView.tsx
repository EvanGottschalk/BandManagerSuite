'use client';

import { ArrowLeft, ExternalLink, Pencil, Send, Share2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { MUSIC_COPY, OUTREACH_COPY, RELEASE_COPY, SOCIAL_PROMOTE_COPY, TRACK_COPY } from '@config/copy';
import {
  COMPARE_MAX_TRACKS,
  COMPARE_PARAM_SEPARATOR,
  MUSIC_TABS,
  RELEASE_TYPES,
  STATS_CHART,
  STATS_PARAMS,
} from '@config/music';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { formatDay } from '@/lib/format';
import { socialCreateHref } from '@/lib/social/posts';
import type { ChartSeries } from '@/lib/music/chartData';
import { newCampaignHref } from '@/lib/outreach/outreach';
import { deleteReleaseAction } from '@/server/music/actions';
import type { ImageAssetOption, ReleaseDetail } from '@/server/music/queries';
import { Artwork } from './Artwork';
import { ArtworkPicker } from './ArtworkPicker';
import { ChartTable, Legend, StackedMonthlyBars, type MonthRow } from './charts/Charts';
import { ReleaseForm } from './MusicForms';
import { TrackList } from './TrackList';

const CATALOG_HREF = MUSIC_TABS[0].href;
const STATS_HREF = MUSIC_TABS.find((t) => t.id === 'stats')!.href;
const COUNT_FORMAT = { kind: 'count' } as const;

export function ReleaseDetailView({
  bandId,
  release,
  images,
  storageReady,
  chart,
  readOnly,
}: {
  bandId: string;
  release: ReleaseDetail;
  images: ImageAssetOption[];
  storageReady: boolean;
  chart: { data: MonthRow[]; series: ChartSeries[] } | null;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const type = RELEASE_TYPES.find((t) => t.id === release.type)?.label ?? release.type;
  const compareIds = release.tracks.slice(0, COMPARE_MAX_TRACKS).map((t) => t.id);
  const compareHref = `${STATS_HREF}?${STATS_PARAMS.tracks}=${compareIds.join(COMPARE_PARAM_SEPARATOR)}`;

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await deleteReleaseAction(bandId, release.id);
      if (result.ok) router.push(CATALOG_HREF);
      else setError(result.error);
    });
  }

  const details: [string, string | null][] = [
    [RELEASE_COPY.details.type, type],
    [RELEASE_COPY.details.date, release.releaseDate ? formatDay(new Date(`${release.releaseDate}T00:00:00Z`)) : null],
    [RELEASE_COPY.details.label, release.label],
    [RELEASE_COPY.details.upc, release.upc],
  ];

  return (
    <div className="flex flex-col gap-8">
      <Link href={CATALOG_HREF} className="inline-flex w-fit items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={ICON_SIZE.button} />
        {RELEASE_COPY.back}
      </Link>

      {error && <Notice tone="danger">{error}</Notice>}

      <section className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="flex w-full max-w-60 flex-col gap-3 self-center sm:self-start">
          <Artwork src={release.artworkSrc} title={release.title} sizes="240px" />
          {!readOnly && (
            <ArtworkPicker
              bandId={bandId}
              releaseId={release.id}
              currentAssetId={release.artworkAssetId}
              hasArtwork={release.artworkSrc !== null}
              images={images}
              storageReady={storageReady}
            />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight italic">{release.title}</h2>
            {release.fromSpotify && <p className="mt-1 text-xs text-fg-subtle">{MUSIC_COPY.fromSpotify}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:max-w-md">
            {details
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-fg-subtle">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
          </dl>
          {release.notes && <p className="max-w-2xl text-sm whitespace-pre-line text-fg-muted">{release.notes}</p>}

          <div className="flex flex-wrap gap-2">
            {release.spotifyUrl && (
              <a href={release.spotifyUrl} target="_blank" rel="noreferrer" className={buttonClasses('ghost', 'sm')}>
                <ExternalLink size={ICON_SIZE.button} />
                {RELEASE_COPY.openOnSpotify}
              </a>
            )}
            {!readOnly && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                  <Pencil size={ICON_SIZE.button} />
                  {RELEASE_COPY.edit}
                </Button>
                <Link href={newCampaignHref('release', release.id)} className={buttonClasses('ghost', 'sm')}>
                  <Send size={ICON_SIZE.button} />
                  {OUTREACH_COPY.startCampaign}
                </Link>
                <Link href={socialCreateHref('release', release.id)} className={buttonClasses('ghost', 'sm')}>
                  <Share2 size={ICON_SIZE.button} />
                  {SOCIAL_PROMOTE_COPY.release}
                </Link>
                {confirming ? (
                  <Button variant="danger" size="sm" onClick={remove} onBlur={() => setConfirming(false)} disabled={pending} autoFocus>
                    {RELEASE_COPY.confirmRemove(release.trackCount)}
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} title={RELEASE_COPY.removeHint}>
                    <Trash2 size={ICON_SIZE.button} />
                    {RELEASE_COPY.remove}
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold italic tracking-tight">{TRACK_COPY.heading}</h2>
        <TrackList bandId={bandId} tracks={release.tracks} releaseId={release.id} readOnly={readOnly} />
      </section>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold italic tracking-tight">{RELEASE_COPY.statsHeading}</h2>
          {release.tracks.length > 0 && (
            <Link href={compareHref} className={buttonClasses('ghost', 'sm')}>
              {RELEASE_COPY.statsLink}
            </Link>
          )}
        </div>
        {chart ? (
          <>
            <Legend series={chart.series} />
            <StackedMonthlyBars data={chart.data} series={chart.series} format={COUNT_FORMAT} height={STATS_CHART.compactHeightPx} />
            <ChartTable data={chart.data} series={chart.series} format={COUNT_FORMAT} />
          </>
        ) : (
          <p className="text-sm text-fg-muted">{RELEASE_COPY.statsEmpty}</p>
        )}
      </Card>

      {!readOnly && (
        <Modal open={editing} onOpenChange={setEditing} title={RELEASE_COPY.dialogEditTitle}>
          {editing && <ReleaseForm bandId={bandId} release={release} onDone={() => setEditing(false)} />}
        </Modal>
      )}
    </div>
  );
}
