import { notFound } from 'next/navigation';
import { AI_CHAT_LIMITS, MANAGER_PROMPT_PARAM } from '@config/ai';
import { ManagerWorkspace } from '@/components/manager/ManagerWorkspace';
import { sectionMetadata } from '@/lib/metadata';
import { loadManagerPage } from '@/server/ai/chat/managerPage';

export const metadata = sectionMetadata('manager');

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Band Manager: a new conversation. `?prompt=` pre-fills the message box (e.g. from Projections). */
export default async function BandManagerPage({ searchParams }: { searchParams: SearchParams }) {
  const [props, params] = await Promise.all([loadManagerPage(null), searchParams]);
  if (!props) notFound();
  const raw = params[MANAGER_PROMPT_PARAM];
  const prompt = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, AI_CHAT_LIMITS.messageMaxChars) ?? '';
  return <ManagerWorkspace {...props} initialDraft={prompt} />;
}
