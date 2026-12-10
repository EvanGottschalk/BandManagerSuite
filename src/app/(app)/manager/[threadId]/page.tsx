import { notFound } from 'next/navigation';
import { ManagerWorkspace } from '@/components/manager/ManagerWorkspace';
import { sectionMetadata } from '@/lib/metadata';
import { loadManagerPage } from '@/server/ai/chat/managerPage';

export const metadata = sectionMetadata('manager');

/** Band Manager: an existing conversation (404 if it isn't the active band's). */
export default async function BandManagerThreadPage({ params }: { params: Promise<{ threadId: string }> }) {
  const { threadId } = await params;
  const props = await loadManagerPage(threadId);
  if (!props) notFound();
  return <ManagerWorkspace {...props} />;
}
