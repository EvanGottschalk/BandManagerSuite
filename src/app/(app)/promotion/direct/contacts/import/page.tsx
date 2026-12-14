import { redirect } from 'next/navigation';
import { DIRECT_CONTACTS_ROUTE } from '@config/outreach';
import { ContactImportView } from '@/components/outreach/ContactImportView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';

/** Direct Promotion → Contacts → Import CSV. Members and up. */
export default async function ContactImportPage() {
  const { band, activeMembership } = await getBandContext();
  if (!roleAtLeast(activeMembership.role, 'member')) redirect(DIRECT_CONTACTS_ROUTE);
  return <ContactImportView key={band.id} bandId={band.id} />;
}
