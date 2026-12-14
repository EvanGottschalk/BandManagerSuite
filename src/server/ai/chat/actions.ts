'use server';

import { revalidatePath } from 'next/cache';
import { AI_CHAT_SECTIONS } from '@config/ai';
import { VALIDATION_COPY } from '@config/copy';
import type { ChatItem, ChatSectionId } from '@/lib/ai/chat';
import { getNavSection } from '@/lib/navigation';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import type { ActionResult } from '@/server/forms';
import { getThreadItems, listThreads, type ThreadSummary } from './queries';

export type GuideChatState = {
  threads: ThreadSummary[];
  thread: { id: string; items: ChatItem[]; lastRowId: string | null } | null;
};

/**
 * A side-panel guide chat: the section's recent threads and one thread's messages (the given
 * one, else the most recent; `threadId: ''` for a new chat). Viewers can read.
 */
export async function loadGuideChatAction(bandId: string, section: ChatSectionId, threadId: string | null): Promise<GuideChatState | null> {
  if (!(await authorizeBand(bandId, 'viewer'))) return null;
  if (!AI_CHAT_SECTIONS.includes(section)) return null;
  const threads = await listThreads(bandId, section);
  const id = threadId === null ? (threads[0]?.id ?? null) : threadId || null;
  const thread = id ? await getThreadItems(bandId, section, id) : null;
  return { threads, thread: thread ? { id: thread.id, items: thread.items, lastRowId: thread.lastRowId } : null };
}

/** Deletes a chat thread and its messages. Members and owners only. */
export async function deleteThreadAction(bandId: string, threadId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.chatThread.deleteMany({ where: { id: threadId, bandId } });
  revalidatePath(getNavSection('manager').href, 'layout');
  return { ok: true };
}
