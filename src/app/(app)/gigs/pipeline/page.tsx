import { PipelineView } from '@/components/gigs/PipelineView';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listBookingContactOptions, listPipelineGigs, listVenueOptions } from '@/server/gigs/queries';

/** Gigs → Pipeline: the booking board. */
export default async function PipelinePage() {
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const [gigs, venues, contacts] = await Promise.all([
    listPipelineGigs(band.id),
    readOnly ? Promise.resolve([]) : listVenueOptions(band.id),
    readOnly ? Promise.resolve([]) : listBookingContactOptions(band.id),
  ]);
  return (
    <PipelineView
      key={band.id}
      bandId={band.id}
      readOnly={readOnly}
      gigs={gigs}
      today={todayString()}
      venues={venues}
      contacts={contacts}
    />
  );
}
