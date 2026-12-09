'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { VALIDATION_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { Prisma } from '@/generated/prisma/client';
import { uniqueSlug } from '@/lib/slug';
import { requireBandAccess } from '@/server/auth/access';
import { requireUser } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import { createBandSchema, type CreateBandFormState } from '@/server/bands/schema';

// A concurrent request could claim the same slug between the check and the insert.
const SLUG_RACE_RETRIES = 3;

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

/** Onboarding: creates a band with the current user as owner, makes it active, and enters the app. */
export async function createBandAction(
  _prev: CreateBandFormState,
  formData: FormData,
): Promise<CreateBandFormState> {
  const user = await requireUser();
  const values = {
    name: formString(formData, 'name'),
    location: formString(formData, 'location'),
    genres: formString(formData, 'genres'),
  };

  const parsed = createBandSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: CreateBandFormState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === 'name' || field === 'location' || field === 'genres') && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return { fieldErrors, values };
  }

  const { name, location, genres } = parsed.data;
  let created = false;

  for (let attempt = 0; attempt < SLUG_RACE_RETRIES && !created; attempt++) {
    const slug = await uniqueSlug(
      name,
      async (s) => (await prisma.band.count({ where: { slug: s } })) > 0,
    );
    try {
      await prisma.$transaction(async (tx) => {
        const band = await tx.band.create({
          data: {
            slug,
            name,
            profile: { create: { location, genres } },
            memberships: { create: { userId: user.id, role: 'owner' } },
          },
        });
        await tx.user.update({ where: { id: user.id }, data: { activeBandId: band.id } });
      });
      created = true;
    } catch (error) {
      const isSlugCollision =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
      if (!isSlugCollision) throw error;
    }
  }

  if (!created) return { formError: VALIDATION_COPY.generic, values };

  revalidatePath('/', 'layout');
  redirect(DEFAULT_ROUTE);
}

/** Band switcher: makes another of the user's bands the active one. */
export async function setActiveBandAction(bandId: string) {
  const user = await requireUser();
  await requireBandAccess(user.id, bandId);
  await prisma.user.update({ where: { id: user.id }, data: { activeBandId: bandId } });
  revalidatePath('/', 'layout');
}
