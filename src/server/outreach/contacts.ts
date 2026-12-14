import { CONTACT_LIMITS } from '@config/contacts';
import type { ContactDraft } from '@/lib/outreach/contactImport';
import { normalizeEmail } from '@/lib/outreach/outreach';
import { prisma } from '@/server/db/client';
import { existingEmails, findContactByEmail } from './queries';
import type { OutreachContactInput } from './schema';

// Contact writes for Direct Promotion (the full CRM form and CSV import).
// Booking contacts on venue pages use saveContact in src/server/gigs/gigs.ts.

export type SaveContactResult =
  | { ok: true; id: string }
  | { ok: false; error: 'notFound' | 'limit' }
  | { ok: false; error: 'duplicate'; existing: { id: string; name: string } };

/** Adds (no `id`) or updates a contact. An email another contact already has is refused. */
export async function saveOutreachContact(
  bandId: string,
  input: OutreachContactInput,
  options: { id?: string | null } = {},
): Promise<SaveContactResult> {
  if (input.email) {
    const existing = await findContactByEmail(bandId, input.email, options.id ?? null);
    if (existing) return { ok: false, error: 'duplicate', existing };
  }
  if (options.id) {
    const { count } = await prisma.contact.updateMany({ where: { id: options.id, bandId }, data: input });
    return count === 0 ? { ok: false, error: 'notFound' } : { ok: true, id: options.id };
  }
  if ((await prisma.contact.count({ where: { bandId } })) >= CONTACT_LIMITS.maxContacts) return { ok: false, error: 'limit' };
  const created = await prisma.contact.create({ data: { ...input, bandId } });
  return { ok: true, id: created.id };
}

/**
 * Saves imported contacts. Emails already saved (checked again here, in case contacts were
 * added since the preview) are skipped, and so is anything past the band's contact limit.
 */
export async function importContacts(
  bandId: string,
  drafts: readonly ContactDraft[],
): Promise<{ created: number; duplicates: number; overLimit: number }> {
  const emails = await existingEmails(bandId);
  const fresh = drafts.filter((d) => !d.email || !emails.has(normalizeEmail(d.email)));
  const room = Math.max(0, CONTACT_LIMITS.maxContacts - (await prisma.contact.count({ where: { bandId } })));
  const kept = fresh.slice(0, room);
  const { count } = await prisma.contact.createMany({ data: kept.map((d) => ({ ...d, bandId })) });
  return { created: count, duplicates: drafts.length - fresh.length, overLimit: fresh.length - kept.length };
}
