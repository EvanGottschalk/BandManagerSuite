import type { ManagerWorkspaceProps } from '@/components/manager/ManagerWorkspace';
import { getNavSection } from '@/lib/navigation';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listNotes } from '@/server/notes/queries';
import { getBudgetStatus } from '../usage';
import { getThreadItems, listThreads } from './queries';

/** Everything the Band Manager pages render. Null when `threadId` isn't one of this band's threads. */
export async function loadManagerPage(threadId: string | null): Promise<ManagerWorkspaceProps | null> {
  const { band, activeMembership } = await getBandContext();
  const section = getNavSection('manager');
  const [threads, thread, notes, budget] = await Promise.all([
    listThreads(band.id, 'band_manager'),
    threadId ? getThreadItems(band.id, 'band_manager', threadId) : null,
    listNotes(band.id),
    getBudgetStatus(band.id),
  ]);
  if (threadId && !thread) return null;

  return {
    title: section.label,
    basePath: section.href,
    bandId: band.id,
    canWrite: roleAtLeast(activeMembership.role, 'member'),
    threads,
    thread,
    notes,
    usage: { ratio: budget.ratio, low: budget.low, exhausted: budget.exhausted },
  };
}
