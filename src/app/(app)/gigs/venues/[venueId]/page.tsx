import { notFound } from 'next/navigation';
import { VenueDetailView } from '@/components/gigs/VenueDetailView';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import { getVenue, listBookingContactOptions, listVenueOptions } from '@/server/gigs/queries';

/** Gigs → one venue. */
export default async function VenuePage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const [venue, profile, venueOptions, contactOptions] = await Promise.all([
    getVenue(band.id, venueId),
    prisma.bandProfile.findUnique({ where: { bandId: band.id }, select: { epkPublished: true } }),
    readOnly ? Promise.resolve([]) : listVenueOptions(band.id),
    readOnly ? Promise.resolve([]) : listBookingContactOptions(band.id),
  ]);
  if (!venue) notFound();

  return (
    <VenueDetailView
      key={venue.id}
      bandId={band.id}
      readOnly={readOnly}
      venue={venue}
      today={todayString()}
      epkPublished={profile?.epkPublished ?? false}
      venueOptions={venueOptions}
      contactOptions={contactOptions}
    />
  );
}
