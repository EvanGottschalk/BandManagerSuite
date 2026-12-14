import { notFound } from 'next/navigation';
import { GigDetailView } from '@/components/gigs/GigDetailView';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import { listReleaseOptions, listTransactions } from '@/server/finance/queries';
import { getGig, listBookingContactOptions, listGigOptions, listVenueOptions } from '@/server/gigs/queries';

// Ledger entries shown on a gig page (a gig rarely has more).
const GIG_ENTRIES_PAGE = 1;

/** Gigs → one gig. */
export default async function GigPage({ params }: { params: Promise<{ gigId: string }> }) {
  const { gigId } = await params;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const gig = await getGig(band.id, gigId);
  if (!gig) notFound();

  const [ledger, profile, venueContacts, venueOptions, contactOptions, releases, gigOptions] = await Promise.all([
    listTransactions(band.id, { kind: null, category: null, releaseId: null, gigId: gig.id, since: null, query: null }, GIG_ENTRIES_PAGE),
    prisma.bandProfile.findUnique({ where: { bandId: band.id }, select: { epkPublished: true } }),
    gig.venueId
      ? prisma.contact.findMany({ where: { bandId: band.id, venueId: gig.venueId }, orderBy: { name: 'asc' }, select: { id: true, name: true, email: true } })
      : Promise.resolve([]),
    readOnly ? Promise.resolve([]) : listVenueOptions(band.id),
    readOnly ? Promise.resolve([]) : listBookingContactOptions(band.id),
    readOnly ? Promise.resolve([]) : listReleaseOptions(band.id),
    readOnly ? Promise.resolve([]) : listGigOptions(band.id, gig.id),
  ]);

  // The gig's booking contact can be pitched even if it isn't saved under this venue.
  const pitchContacts =
    gig.bookingContact && !venueContacts.some((c) => c.id === gig.bookingContact!.id)
      ? [{ id: gig.bookingContact.id, name: gig.bookingContact.name, email: gig.bookingContact.email }, ...venueContacts]
      : venueContacts;

  return (
    <GigDetailView
      key={gig.id}
      bandId={band.id}
      readOnly={readOnly}
      gig={gig}
      today={todayString()}
      entries={ledger.items}
      venueContacts={pitchContacts}
      epkPublished={profile?.epkPublished ?? false}
      venueOptions={venueOptions}
      contactOptions={contactOptions}
      releaseOptions={releases.map((r) => ({ value: r.id, label: r.title }))}
      gigOptions={gigOptions}
    />
  );
}
