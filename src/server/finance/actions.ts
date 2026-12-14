'use server';

import { revalidatePath } from 'next/cache';
import { VALIDATION_COPY } from '@config/copy';
import { BASE_CURRENCY, CURRENCIES, FINANCE_TABS, PROJECTION_LIMITS } from '@config/finance';
import { GIGS_TABS } from '@config/gigs';
import { Prisma } from '@/generated/prisma/client';
import { sanitizeAssumptions } from '@/lib/finance/projection';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { firstErrorPerField, formString, type ActionResult } from '@/server/forms';
import { getExchangeRate } from './rates';
import {
  TRANSACTION_FORM_FIELDS,
  projectionNameSchema,
  transactionFormSchema,
  type TransactionFormState,
} from './schema';
import { saveTransaction } from './transactions';

/** Every Costs & Revenue page reads the ledger, so they refresh together (and gig pages show gig money). */
function revalidateFinance() {
  revalidatePath(FINANCE_TABS[0].href, 'layout');
  revalidatePath(GIGS_TABS[0].href, 'layout');
}

/** Adds a ledger entry (no `transactionId`) or updates one. Members and owners only. */
export async function saveTransactionAction(_prev: TransactionFormState, formData: FormData): Promise<TransactionFormState> {
  const bandId = formString(formData, 'bandId');
  const transactionId = formString(formData, 'transactionId');
  const values = Object.fromEntries(TRANSACTION_FORM_FIELDS.map((f) => [f, formString(formData, f)])) as Record<
    (typeof TRANSACTION_FORM_FIELDS)[number],
    string
  >;

  const access = await authorizeBand(bandId, 'member');
  if (!access) return { formError: VALIDATION_COPY.notAllowed, values };

  const parsed = transactionFormSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: firstErrorPerField(parsed.error), values };

  const result = await saveTransaction(bandId, access.user.id, parsed.data, { id: transactionId || null });
  if (!result.ok) {
    if (result.error === 'rate') return { fieldErrors: { rate: VALIDATION_COPY.rateUnavailable }, values };
    if (result.error === 'limit') return { formError: VALIDATION_COPY.tooManyTransactions, values };
    return { formError: VALIDATION_COPY.notFound, values };
  }
  revalidateFinance();
  return { savedAt: Date.now() };
}

export async function deleteTransactionAction(bandId: string, transactionId: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.transaction.deleteMany({ where: { id: transactionId, bandId } });
  revalidateFinance();
  return { ok: true };
}

/** The exchange rate to the base currency on a day, for the ledger form's "Look up" button. */
export async function lookupRateAction(
  bandId: string,
  currency: string,
  date: string,
): Promise<{ ok: true; rate: number } | { ok: false; error: string }> {
  const access = await authorizeBand(bandId, 'viewer');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  if (!(CURRENCIES as readonly string[]).includes(currency)) return { ok: false, error: VALIDATION_COPY.generic };
  const rate = await getExchangeRate(currency, BASE_CURRENCY, date);
  return rate === null ? { ok: false, error: VALIDATION_COPY.rateUnavailable } : { ok: true, rate };
}

/** Saves a Projections scenario: a new one (no `id`) or over an existing one. */
export async function saveProjectionAction(
  bandId: string,
  scenario: { id: string | null; name: string; assumptions: unknown },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  const name = projectionNameSchema.safeParse(scenario.name);
  if (!name.success) return { ok: false, error: name.error.issues[0]?.message ?? VALIDATION_COPY.generic };
  const assumptions = sanitizeAssumptions(scenario.assumptions) as Prisma.InputJsonObject;

  if (scenario.id) {
    const { count } = await prisma.projection.updateMany({
      where: { id: scenario.id, bandId },
      data: { name: name.data, assumptions },
    });
    if (count === 0) return { ok: false, error: VALIDATION_COPY.notFound };
    revalidateFinance();
    return { ok: true, id: scenario.id };
  }

  const count = await prisma.projection.count({ where: { bandId } });
  if (count >= PROJECTION_LIMITS.maxScenarios) return { ok: false, error: VALIDATION_COPY.tooManyScenarios };
  const created = await prisma.projection.create({
    data: { bandId, name: name.data, assumptions, createdById: access.user.id },
  });
  revalidateFinance();
  return { ok: true, id: created.id };
}

export async function deleteProjectionAction(bandId: string, id: string): Promise<ActionResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  await prisma.projection.deleteMany({ where: { id, bandId } });
  revalidateFinance();
  return { ok: true };
}
