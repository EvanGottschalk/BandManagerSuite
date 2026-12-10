import { AI_CHAT_LIMITS } from '@config/ai';
import type { ChatItem, ChatSectionId } from '@/lib/ai/chat';
import { prisma } from '@/server/db/client';
import { toChatItems } from './history';

export type ThreadSummary = { id: string; title: string; updatedAt: string };

/** The band's threads in one chat section, most recently active first. */
export async function listThreads(bandId: string, section: ChatSectionId): Promise<ThreadSummary[]> {
  const threads = await prisma.chatThread.findMany({
    where: { bandId, section },
    orderBy: { updatedAt: 'desc' },
    take: AI_CHAT_LIMITS.threadListLimit,
    select: { id: true, title: true, updatedAt: true },
  });
  return threads.map((t) => ({ id: t.id, title: t.title, updatedAt: t.updatedAt.toISOString() }));
}

/** A thread's messages as chat bubbles, or null if it isn't this band's thread in this section. */
export async function getThreadItems(
  bandId: string,
  section: ChatSectionId,
  threadId: string,
): Promise<{ id: string; title: string; items: ChatItem[]; lastRowId: string | null } | null> {
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, bandId, section },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });
  if (!thread) return null;
  return {
    id: thread.id,
    title: thread.title,
    items: toChatItems(thread.messages.map((m) => ({ id: m.id, role: m.role, content: m.content }))),
    // Changes whenever a message is stored; the chat panel uses it to drop its live copy.
    lastRowId: thread.messages.at(-1)?.id ?? null,
  };
}
