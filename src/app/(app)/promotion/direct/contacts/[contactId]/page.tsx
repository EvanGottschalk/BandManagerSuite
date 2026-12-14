import { notFound } from 'next/navigation';
import { ContactDetailView } from '@/components/outreach/ContactDetailView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { getOutreachContact, listCampaignOptions } from '@/server/outreach/queries';

/** Direct Promotion → one contact. */
export default async function ContactPage({ params }: { params: Promise<{ contactId: string }> }) {
  const { contactId } = await params;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const [contact, campaigns] = await Promise.all([
    getOutreachContact(band.id, contactId),
    readOnly ? Promise.resolve([]) : listCampaignOptions(band.id),
  ]);
  if (!contact) notFound();
  const inCampaigns = new Set(contact.threads.map((t) => t.campaignId));

  return (
    <ContactDetailView
      key={contact.id}
      bandId={band.id}
      readOnly={readOnly}
      contact={contact}
      campaigns={campaigns.filter((c) => !inCampaigns.has(c.value))}
    />
  );
}
