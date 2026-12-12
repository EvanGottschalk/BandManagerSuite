import { BASE_CURRENCY } from '@config/finance';
import { ProjectionsView } from '@/components/finance/ProjectionsView';
import { defaultAssumptions } from '@/lib/finance/projection';
import { monthsBack } from '@/lib/music/stats';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { loadProjectionBaseline } from '@/server/finance/baseline';
import { listProjections } from '@/server/finance/queries';

/** Costs & Revenue → Projections: scenario builder. */
export default async function ProjectionsPage() {
  const { band, activeMembership } = await getBandContext();
  const now = new Date();
  const [scenarios, baseline] = await Promise.all([
    listProjections(band.id),
    loadProjectionBaseline(band.id, defaultAssumptions().streamsPerFan, now),
  ]);

  return (
    <ProjectionsView
      key={band.id}
      bandId={band.id}
      readOnly={!roleAtLeast(activeMembership.role, 'member')}
      scenarios={scenarios}
      baseline={baseline}
      startMonth={monthsBack(1, now)[0]!}
      currency={BASE_CURRENCY}
    />
  );
}
