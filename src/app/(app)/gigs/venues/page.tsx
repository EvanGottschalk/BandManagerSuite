import { VenuesView } from '@/components/gigs/VenuesView';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listVenues } from '@/server/gigs/queries';

/** Gigs → Venues. */
export default async function VenuesPage() {
  const { band, activeMembership } = await getBandContext();
  const venues = await listVenues(band.id, todayString());
  return <VenuesView key={band.id} bandId={band.id} readOnly={!roleAtLeast(activeMembership.role, 'member')} venues={venues} />;
}
