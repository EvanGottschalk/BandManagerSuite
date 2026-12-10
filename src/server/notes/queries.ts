import { prisma } from '@/server/db/client';
import type { ManagerNoteView } from './schema';

/** The band's manager notes, most recently changed first. */
export async function listNotes(bandId: string): Promise<ManagerNoteView[]> {
  const notes = await prisma.managerNote.findMany({ where: { bandId }, orderBy: { updatedAt: 'desc' } });
  return notes.map((n) => ({ id: n.id, kind: n.kind, text: n.text, updatedAt: n.updatedAt.toISOString() }));
}
