'use server';

import { revalidatePath } from 'next/cache';
import { AI_ERROR_COPY, VALIDATION_COPY } from '@config/copy';
import { FINANCE_TABS } from '@config/finance';
import { GIGS_TABS } from '@config/gigs';
import type { GigStatus } from '@/generated/prisma/enums';
import { aiErrorMessage } from '@/server/ai/client';
import { getBudgetStatus, recordUsage } from '@/server/ai/usage';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { firstErrorPerField, formString, type ActionResult } from '@/server/forms';
import { createVenue, saveContact, saveGig, updateVenue } from './gigs';
import { generatePitch, loadPitchMaterial, type PitchResult } from './pitch';
import {
  CONTACT_FORM_FIELDS,
  GIG_FORM_FIELDS,
  VENUE_FORM_FIELDS,
  contactFormSchema,
  gigFormSchema,
  gigStatusSchema,
  pitchRequestSchema,
  venueFormSchema,
  type ContactFormState,
  type GigFormState,
  type VenueFormState,
} from './schema';

/** Gig pages, and the ledger (gig names and per-gig money appear there), refresh together. */
function revalidateGigs() {
  revalidatePath(GIGS_TABS[0].href, 'layout');
  revalidatePath(FINANCE_TABS[0].href, 'layout');
}

function readValues<F extends string>(formData: FormData, fields: readonly F[]): Record<F, string> {
  return Object.fromEntries(fields.map((f) => [f, formString(formData, f)])) as Record<F, string>;
}

/** Adds a gig (no `gigId`) or updates one. Members and owners only. */
export async function saveGigAction(_prev: GigFormState, formData: FormData): Promise<GigFormState> {
  const bandId = formString(formData, 'bandId');
  const gigId = formString(formData, 'gigId');
  const values = readValues(formData, GIG_FORM_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = gigFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const result = await saveGig(bandId, access.user.id, parsed.data, { id: gigId || null });
  if (!result.ok) {
    const formError = {
      limit: VALIDATION_COPY.tooManyGigs,
      venueLimit: VALIDATION_COPY.tooManyVenues,
      venue: VALIDATION_COPY.notFound,
      contact: VALIDATION_COPY.notFound,
      notFound: VALIDATION_COPY.notFound,
    }[result.error];
    return { formError, values };
  }
  revalidateGigs();
  return { savedAt: Date.now(), gigId: result.id };
}

export async function deleteGigAction(bandId: string, gigId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  // Linked ledger entries stay (their gig link is cleared by the database).
  await prisma.gig.deleteMany({ where: { id: gigId, bandId } });
  revalidateGigs();
  return { ok: true };
}

/** Moves a gig to another status (pipeline board, status menu on the gig page). */
export async function setGigStatusAction(bandId: string, gigId: string, status: GigStatus): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  const parsed = gigStatusSchema.safeParse(status);
  if (!parsed.success) return { ok: false, error: VALIDATION_COPY.generic };
  const { count } = await prisma.gig.updateMany({ where: { id: gigId, bandId }, data: { status: parsed.data } });
  if (count === 0) return { ok: false, error: VALIDATION_COPY.notFound };
  revalidateGigs();
  return { ok: true };
}

/** Adds a venue (no `venueId`) or updates one. */
export async function saveVenueAction(_prev: VenueFormState, formData: FormData): Promise<VenueFormState> {
  const bandId = formString(formData, 'bandId');
  const venueId = formString(formData, 'venueId');
  const values = readValues(formData, VENUE_FORM_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = venueFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const result = venueId ? await updateVenue(bandId, venueId, parsed.data) : await createVenue(bandId, parsed.data);
  if (!result.ok) {
    return { formError: result.error === 'limit' ? VALIDATION_COPY.tooManyVenues : VALIDATION_COPY.notFound, values };
  }
  revalidateGigs();
  return { savedAt: Date.now(), venueId: result.id };
}

/** Deletes a venue. Its gigs stay (without a venue); its contacts stay (without a venue). */
export async function deleteVenueAction(bandId: string, venueId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.venue.deleteMany({ where: { id: venueId, bandId } });
  revalidateGigs();
  return { ok: true };
}

/** Adds a contact (no `contactId`, optionally at `venueId`) or updates one. */
export async function saveContactAction(_prev: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const bandId = formString(formData, 'bandId');
  const contactId = formString(formData, 'contactId');
  const venueId = formString(formData, 'venueId');
  const values = readValues(formData, CONTACT_FORM_FIELDS);

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = contactFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const result = await saveContact(bandId, parsed.data, { id: contactId || null, venueId: venueId || null });
  if (!result.ok) {
    return { formError: result.error === 'limit' ? VALIDATION_COPY.tooManyContacts : VALIDATION_COPY.notFound, values };
  }
  revalidateGigs();
  return { savedAt: Date.now() };
}

export async function deleteContactAction(bandId: string, contactId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.contact.deleteMany({ where: { id: contactId, bandId } });
  revalidateGigs();
  return { ok: true };
}

/** "Draft a booking pitch": writes a pitch email to a venue (optionally for a gig and a contact). */
export async function draftBookingPitchAction(
  bandId: string,
  request: { venueId: string; gigId: string | null; contactId: string | null; notes: string },
): Promise<PitchResult & { recipientEmail?: string | null }> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  const parsed = pitchRequestSchema.safeParse(request);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? VALIDATION_COPY.generic };
  if ((await getBudgetStatus(bandId)).exhausted) return { ok: false, error: AI_ERROR_COPY.budgetExhausted };

  const loaded = await loadPitchMaterial(bandId, parsed.data);
  if (!loaded.ok) return { ok: false, error: VALIDATION_COPY.notFound };

  try {
    const result = await generatePitch(loaded.material, (model, usage) =>
      recordUsage({ bandId, userId: access.user.id, task: 'pitch', model, usage }),
    );
    return result.ok ? { ...result, recipientEmail: loaded.recipientEmail } : result;
  } catch (error) {
    return { ok: false, error: aiErrorMessage(error) };
  }
}
