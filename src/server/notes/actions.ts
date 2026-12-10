'use server';

import { revalidatePath } from 'next/cache';
import { MANAGER_NOTE_LIMITS } from '@config/ai';
import { VALIDATION_COPY } from '@config/copy';
import { getNavSection } from '@/lib/navigation';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { firstErrorPerField, formString, type ActionResult } from '@/server/forms';
import { NOTE_FORM_FIELDS, noteFormSchema, type NoteFormState } from './schema';

const revalidateManager = () => revalidatePath(getNavSection('manager').href, 'layout');

/** Adds a manager note (no `noteId`) or updates one. Members and owners only. */
export async function saveNoteAction(_prev: NoteFormState, formData: FormData): Promise<NoteFormState> {
  const bandId = formString(formData, 'bandId');
  const noteId = formString(formData, 'noteId');
  const values = Object.fromEntries(NOTE_FORM_FIELDS.map((f) => [f, formString(formData, f)])) as NonNullable<
    NoteFormState['values']
  >;

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = noteFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  if (noteId) {
    const { count } = await prisma.managerNote.updateMany({ where: { id: noteId, bandId }, data: parsed.data });
    if (count === 0) return { formError: VALIDATION_COPY.notFound, values };
  } else {
    const count = await prisma.managerNote.count({ where: { bandId } });
    if (count >= MANAGER_NOTE_LIMITS.maxNotes) return { formError: VALIDATION_COPY.tooManyNotes, values };
    await prisma.managerNote.create({ data: { ...parsed.data, bandId, createdById: access.user.id } });
  }

  revalidateManager();
  return { savedAt: Date.now() };
}

export async function deleteNoteAction(bandId: string, noteId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.managerNote.deleteMany({ where: { id: noteId, bandId } });
  revalidateManager();
  return { ok: true };
}
