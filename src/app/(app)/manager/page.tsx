import { notFound } from 'next/navigation';
import { ManagerWorkspace } from '@/components/manager/ManagerWorkspace';
import { sectionMetadata } from '@/lib/metadata';
import { loadManagerPage } from '@/server/ai/chat/managerPage';

export const metadata = sectionMetadata('manager');

/** Band Manager: a new conversation. */
export default async function BandManagerPage() {
  const props = await loadManagerPage(null);
  if (!props) notFound();
  return <ManagerWorkspace {...props} />;
}
