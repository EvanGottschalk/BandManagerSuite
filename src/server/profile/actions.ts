'use server';

import { revalidatePath } from 'next/cache';
import { VALIDATION_COPY } from '@config/copy';
import { getNavSection } from '@/lib/navigation';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { formString, type ActionResult } from '@/server/forms';
import { PROFILE_FORM_FIELDS, parseProfileForm, type ProfileFormState } from '@/server/profile/schema';

/** Saves the Band Profile details form (band name + profile fields + links). Members and owners only. */
export async function saveProfileAction(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const bandId = formString(formData, 'bandId');
  const values = Object.fromEntries(PROFILE_FORM_FIELDS.map((f) => [f, formString(formData, f)]));

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = parseProfileForm(values);
  if (!parsed.success) return { fieldErrors: parsed.fieldErrors, values };

  const { name, links, ...profile } = parsed.data;
  await prisma.band.update({
    where: { id: bandId },
    data: {
      name,
      profile: {
        upsert: {
          create: { ...profile, links },
          update: { ...profile, links },
        },
      },
    },
  });

  // Band name shows in the shell (band switcher), so refresh the whole app layout.
  revalidatePath('/', 'layout');
  return { savedAt: Date.now() };
}

/** Publishes or unpublishes the public EPK. Owners only, since it makes band data public. */
export async function setEpkPublishedAction(bandId: string, published: boolean): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  await prisma.bandProfile.upsert({
    where: { bandId },
    create: { bandId, epkPublished: published },
    update: { epkPublished: published },
  });
  revalidatePath(getNavSection('profile').href, 'layout');
  return { ok: true };
}
