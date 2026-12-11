import { notFound } from 'next/navigation';
import { DEFAULT_CURRENCY } from '@config/music';
import { ReleaseDetailView } from '@/components/music/ReleaseDetailView';
import { platformChart } from '@/lib/music/chartData';
import { grandTotal, monthlyTotals, monthsBack, rangeStart } from '@/lib/music/stats';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { getRelease, listImageAssets, loadStatInputs } from '@/server/music/queries';
import { getStorage } from '@/server/storage';

const RELEASE_CHART_MONTHS = 12;

/** Music Manager → one release: artwork, details, tracklist, and streams by month. */
export default async function ReleasePage({ params }: { params: Promise<{ releaseId: string }> }) {
  const { releaseId } = await params;
  const { band, activeMembership } = await getBandContext();
  const release = await getRelease(band.id, releaseId);
  if (!release) notFound();

  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const now = new Date();
  const months = monthsBack(RELEASE_CHART_MONTHS, now);
  const trackIds = release.tracks.map((t) => t.id);
  const [images, inputs] = await Promise.all([
    readOnly ? Promise.resolve([]) : listImageAssets(band.id),
    trackIds.length
      ? loadStatInputs(band.id, { since: rangeStart(RELEASE_CHART_MONTHS, now), trackIds })
      : Promise.resolve([]),
  ]);
  const cells = monthlyTotals(inputs, 'streams', DEFAULT_CURRENCY);

  return (
    <ReleaseDetailView
      key={release.id}
      bandId={band.id}
      release={release}
      images={images}
      storageReady={getStorage() !== null}
      chart={grandTotal(cells, months) > 0 ? platformChart(cells, months) : null}
      readOnly={readOnly}
    />
  );
}
