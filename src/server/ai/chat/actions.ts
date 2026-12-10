'use server';

import { revalidatePath } from 'next/cache';
import { VALIDATION_COPY } from '@config/copy';
import { getNavSection } from '@/lib/navigation';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import type { ActionResult } from '@/server/forms';

/** Deletes a chat thread and its messages. Members and owners only. */
export async function deleteThreadAction(bandId: string, threadId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.chatThread.deleteMany({ where: { id: threadId, bandId } });
  revalidatePath(getNavSection('manager').href, 'layout');
  return { ok: true };
}
