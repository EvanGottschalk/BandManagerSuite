'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';
import { AUTH_ROUTES } from '@config/auth';
import { NOTIFY_COPY, SETTINGS_ERROR_COPY, VALIDATION_COPY } from '@config/copy';
import { AI_MONTHLY_TOKEN_BUDGET_PER_BAND } from '@config/ai';
import {
  ACCOUNT_LIMITS,
  AI_PREFERENCE_LIMITS,
  AI_TONES,
  DELETE_ACCOUNT_CONFIRM_WORD,
  INVITE_LIMITS,
  MEMBERSHIP_ROLES,
  SETTINGS_NOTIFICATIONS_ROUTE,
} from '@config/settings';
import { BAND_FORM_LIMITS } from '@config/ui_config';
import type { MembershipRole } from '@/generated/prisma/enums';
import { deviceLabel, keepsAnOwner, setNotify } from '@/lib/settings';
import { signOut } from '@/auth';
import { authorizeBand } from '@/server/auth/guard';
import { requireUser } from '@/server/auth/session';
import { prisma } from '@/server/db/client';
import type { ActionResult } from '@/server/forms';
import { isPushConfigured, sendPush } from '@/server/notify/push';
import { deleteBandCompletely } from './bands';
import { acceptInvite, createInvite } from './invites';
import { loadAccount } from './queries';

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const ROLE_IDS = MEMBERSHIP_ROLES.map((r) => r.id) as [MembershipRole, ...MembershipRole[]];
const roleSchema = z.enum(ROLE_IDS);

// Every Settings page reads band-wide data (names, roles), and the shell shows the band list.
const refresh = () => revalidatePath('/', 'layout');

// --- Account ----------------------------------------------------------------------------------

export async function updateNameAction(name: string): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.string().trim().min(1, SETTINGS_ERROR_COPY.nameRequired).max(ACCOUNT_LIMITS.nameMaxLength, VALIDATION_COPY.tooLong).safeParse(name);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  await prisma.user.update({ where: { id: user.id }, data: { name: parsed.data } });
  refresh();
  return { ok: true };
}

/** The welcome tour: finished or skipped (seen = true), or "show it again" (seen = false). */
export async function setTourSeenAction(seen: boolean): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { tourSeenAt: seen ? new Date() : null } });
  if (!seen) refresh();
  return { ok: true };
}

/**
 * Deletes the account. Bands where this person is the only member go with it. Refused while they
 * are the only owner of a band that has other members (they must make someone else owner first).
 */
export async function deleteAccountAction(confirm: string): Promise<ActionResult> {
  const user = await requireUser();
  if (confirm.trim() !== DELETE_ACCOUNT_CONFIRM_WORD) return fail(SETTINGS_ERROR_COPY.confirmWord);
  const plan = await loadAccount(user.id);
  if (plan.blockers.length > 0) return fail(SETTINGS_ERROR_COPY.soleOwner(plan.blockers.map((b) => b.bandName).join(', ')));
  for (const band of plan.deleteBands) await deleteBandCompletely(band.bandId);
  await prisma.user.delete({ where: { id: user.id } });
  await signOut({ redirectTo: AUTH_ROUTES.signIn });
  return { ok: true };
}

// --- Band & members ---------------------------------------------------------------------------

export async function renameBandAction(bandId: string, name: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const parsed = z.string().trim().min(1, VALIDATION_COPY.bandNameRequired).max(BAND_FORM_LIMITS.nameMaxLength, VALIDATION_COPY.bandNameTooLong).safeParse(name);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  await prisma.band.update({ where: { id: bandId }, data: { name: parsed.data } });
  refresh();
  return { ok: true };
}

async function bandRoles(bandId: string) {
  return prisma.membership.findMany({ where: { bandId }, select: { id: true, userId: true, role: true } });
}

export async function changeRoleAction(bandId: string, membershipId: string, role: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const parsed = roleSchema.safeParse(role);
  if (!parsed.success) return fail(VALIDATION_COPY.generic);
  const members = await bandRoles(bandId);
  const target = members.find((m) => m.id === membershipId);
  if (!target) return fail(SETTINGS_ERROR_COPY.memberGone);
  if (!keepsAnOwner(members, target.userId, parsed.data)) return fail(SETTINGS_ERROR_COPY.lastOwner);
  await prisma.membership.update({ where: { id: target.id }, data: { role: parsed.data } });
  refresh();
  return { ok: true };
}

export async function removeMemberAction(bandId: string, membershipId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const members = await bandRoles(bandId);
  const target = members.find((m) => m.id === membershipId);
  if (!target) return { ok: true };
  if (target.userId === access.user.id) return fail(SETTINGS_ERROR_COPY.useLeave);
  if (!keepsAnOwner(members, target.userId, null)) return fail(SETTINGS_ERROR_COPY.lastOwner);
  await prisma.membership.delete({ where: { id: target.id } });
  refresh();
  return { ok: true };
}

/** Leaves the band (and switches to another band, or onboarding when there's none). */
export async function leaveBandAction(bandId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'viewer');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const members = await bandRoles(bandId);
  if (members.length <= 1) return fail(SETTINGS_ERROR_COPY.onlyMember);
  if (!keepsAnOwner(members, access.user.id, null)) return fail(SETTINGS_ERROR_COPY.lastOwner);
  await prisma.membership.delete({ where: { id: access.membership.id } });
  await prisma.user.update({ where: { id: access.user.id }, data: { activeBandId: null } });
  refresh();
  return { ok: true };
}

export async function deleteBandAction(bandId: string, confirmName: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const band = await prisma.band.findUnique({ where: { id: bandId }, select: { name: true } });
  if (!band) return { ok: true };
  if (confirmName.trim() !== band.name.trim()) return fail(SETTINGS_ERROR_COPY.confirmName);
  await deleteBandCompletely(bandId);
  refresh();
  return { ok: true };
}

// --- Invites ----------------------------------------------------------------------------------

export async function createInviteAction(
  bandId: string,
  input: { email: string; role: string },
): Promise<{ ok: true; link: string; emailed: boolean } | Fail> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const parsed = z
    .object({
      email: z
        .string()
        .trim()
        .max(INVITE_LIMITS.emailMaxLength, VALIDATION_COPY.tooLong)
        .transform((v) => v.toLowerCase() || null)
        .pipe(z.email(SETTINGS_ERROR_COPY.email).nullable()),
      role: roleSchema,
    })
    .safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const band = await prisma.band.findUniqueOrThrow({ where: { id: bandId }, select: { name: true } });
  const result = await createInvite({
    bandId,
    bandName: band.name,
    inviterName: access.user.name || access.user.email || band.name,
    createdById: access.user.id,
    email: parsed.data.email,
    role: parsed.data.role,
  });
  if (result === 'tooMany') return fail(SETTINGS_ERROR_COPY.tooManyInvites);
  refresh();
  return { ok: true, ...result };
}

export async function revokeInviteAction(bandId: string, inviteId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  await prisma.bandInvite.updateMany({ where: { id: inviteId, bandId, acceptedAt: null }, data: { revokedAt: new Date() } });
  refresh();
  return { ok: true };
}

/** The invite page's "Join": signs the person into the band and makes it their active band. */
export async function acceptInviteAction(token: string): Promise<{ ok: true } | Fail> {
  const user = await requireUser();
  const result = await acceptInvite(String(token), user);
  if (!result.ok) return fail(SETTINGS_ERROR_COPY.invite[result.state === 'valid' ? 'missing' : result.state]);
  refresh();
  return { ok: true };
}

// --- AI preferences ---------------------------------------------------------------------------

export async function saveAiVoiceAction(bandId: string, input: { tone: string | null; voiceNotes: string }): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const tone = input.tone && AI_TONES.some((t) => t.id === input.tone) ? input.tone : null;
  const notes = String(input.voiceNotes ?? '').trim();
  if (notes.length > AI_PREFERENCE_LIMITS.voiceNotesMaxLength) return fail(VALIDATION_COPY.tooLong);
  await prisma.band.update({ where: { id: bandId }, data: { aiTone: tone, aiVoiceNotes: notes || null } });
  revalidatePath('/settings', 'layout');
  return { ok: true };
}

/** Sets the band's monthly AI allowance (owners), or back to the default (null). */
export async function setBudgetAction(bandId: string, tokens: number | null): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'owner');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  if (tokens !== null) {
    const ok = Number.isInteger(tokens) && tokens >= AI_PREFERENCE_LIMITS.budgetMin && tokens <= AI_MONTHLY_TOKEN_BUDGET_PER_BAND;
    if (!ok) return fail(SETTINGS_ERROR_COPY.budgetRange);
  }
  await prisma.band.update({ where: { id: bandId }, data: { aiMonthlyBudget: tokens === AI_MONTHLY_TOKEN_BUDGET_PER_BAND ? null : tokens } });
  refresh();
  return { ok: true };
}

// --- Notifications ----------------------------------------------------------------------------

export async function setNotifyAction(bandId: string, event: string, channel: string, on: boolean): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'viewer');
  if (!access) return fail(VALIDATION_COPY.notAllowed);
  const next = setNotify(access.membership.notify, event, channel, Boolean(on));
  if (!next) return fail(VALIDATION_COPY.generic);
  await prisma.membership.update({ where: { id: access.membership.id }, data: { notify: next } });
  revalidatePath(SETTINGS_NOTIFICATIONS_ROUTE);
  return { ok: true };
}

const subscriptionSchema = z.object({
  endpoint: z.url().max(2048),
  keys: z.object({ p256dh: z.string().min(1).max(256), auth: z.string().min(1).max(256) }),
});

/** Saves this browser's push subscription for the signed-in user. */
export async function savePushDeviceAction(subscription: unknown): Promise<ActionResult> {
  const user = await requireUser();
  if (!isPushConfigured()) return fail(SETTINGS_ERROR_COPY.pushOff);
  const parsed = subscriptionSchema.safeParse(subscription);
  if (!parsed.success || !parsed.data.endpoint.startsWith('https://')) return fail(VALIDATION_COPY.generic);
  const { endpoint, keys } = parsed.data;
  const device = deviceLabel((await headers()).get('user-agent'));
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth, device },
    create: { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, device },
  });
  revalidatePath(SETTINGS_NOTIFICATIONS_ROUTE);
  return { ok: true };
}

/** Forgets a device (by endpoint from this browser, or by id from the device list). */
export async function removePushDeviceAction(ref: { endpoint?: string; id?: string }): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.pushSubscription.deleteMany({
    where: { userId: user.id, ...(ref.id ? { id: String(ref.id) } : { endpoint: String(ref.endpoint ?? '') }) },
  });
  revalidatePath(SETTINGS_NOTIFICATIONS_ROUTE);
  return { ok: true };
}

/** Sends a test notification to every device of the signed-in user. */
export async function testPushAction(): Promise<{ ok: true; sent: number } | Fail> {
  const user = await requireUser();
  if (!isPushConfigured()) return fail(SETTINGS_ERROR_COPY.pushOff);
  const devices = await prisma.pushSubscription.findMany({ where: { userId: user.id } });
  if (devices.length === 0) return fail(SETTINGS_ERROR_COPY.noDevices);
  let sent = 0;
  for (const device of devices) {
    const result = await sendPush(device, { title: NOTIFY_COPY.testTitle, body: NOTIFY_COPY.testBody, url: SETTINGS_NOTIFICATIONS_ROUTE });
    if (result === 'gone') await prisma.pushSubscription.delete({ where: { id: device.id } });
    if (result === 'ok') sent += 1;
  }
  revalidatePath(SETTINGS_NOTIFICATIONS_ROUTE);
  return sent > 0 ? { ok: true, sent } : fail(SETTINGS_ERROR_COPY.pushFailed);
}
