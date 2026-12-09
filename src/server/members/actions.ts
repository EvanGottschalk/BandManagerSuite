'use server';

import { revalidatePath } from 'next/cache';
import { MEMBER_FORM_LIMITS, PROFILE_TABS } from '@config/band_profile';
import { VALIDATION_COPY } from '@config/copy';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { firstErrorPerField, formString, type ActionResult } from '@/server/forms';
import { MEMBER_FORM_FIELDS, memberFormSchema, type MemberFormState } from '@/server/members/schema';

function revalidateProfile() {
  // Revalidate every profile tab: the lineup also feeds the completeness meter on the details tab.
  revalidatePath(PROFILE_TABS[0].href, 'layout');
}

/** Adds a member (no `memberId`) or updates one. Members and owners only. */
export async function saveMemberAction(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  const bandId = formString(formData, 'bandId');
  const memberId = formString(formData, 'memberId');
  const values = Object.fromEntries(MEMBER_FORM_FIELDS.map((f) => [f, formString(formData, f)])) as NonNullable<
    MemberFormState['values']
  >;

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = memberFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  if (memberId) {
    const { count } = await prisma.bandMember.updateMany({ where: { id: memberId, bandId }, data: parsed.data });
    if (count === 0) return { formError: VALIDATION_COPY.notFound, values };
  } else {
    const existing = await prisma.bandMember.aggregate({
      where: { bandId },
      _count: true,
      _max: { sortOrder: true },
    });
    if (existing._count >= MEMBER_FORM_LIMITS.maxMembers) return { formError: VALIDATION_COPY.tooManyMembers, values };
    await prisma.bandMember.create({
      data: { ...parsed.data, bandId, sortOrder: (existing._max.sortOrder ?? -1) + 1 },
    });
  }

  revalidateProfile();
  return { savedAt: Date.now() };
}

export async function deleteMemberAction(bandId: string, memberId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.bandMember.deleteMany({ where: { id: memberId, bandId } });
  revalidateProfile();
  return { ok: true };
}

/** Swaps a member with its neighbor in lineup order. */
export async function moveMemberAction(bandId: string, memberId: string, direction: 'up' | 'down'): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };

  const lineup = await prisma.bandMember.findMany({
    where: { bandId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: { id: true },
  });
  const from = lineup.findIndex((m) => m.id === memberId);
  const to = direction === 'up' ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= lineup.length) return { ok: true };

  [lineup[from], lineup[to]] = [lineup[to]!, lineup[from]!];
  // Rewrite every sortOrder so legacy ties can't make the swap a no-op.
  await prisma.$transaction(
    lineup.map((m, index) => prisma.bandMember.update({ where: { id: m.id }, data: { sortOrder: index } })),
  );
  revalidateProfile();
  return { ok: true };
}
