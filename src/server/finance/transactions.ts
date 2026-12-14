import { BASE_CURRENCY, TRANSACTION_LIMITS } from '@config/finance';
import { Prisma, type TransactionSource } from '@/generated/prisma/client';
import { round2 } from '@/lib/finance/summary';
import { prisma } from '@/server/db/client';
import { getExchangeRate } from './rates';
import type { TransactionInput } from './schema';

// Saving ledger entries, shared by the Ledger form and the Band Manager's add_transaction tool.

export type SaveTransactionError = 'notFound' | 'release' | 'gig' | 'rate' | 'limit';
export type SaveTransactionResult = { ok: true; id: string; rate: number; baseAmount: number } | { ok: false; error: SaveTransactionError };

/** Creates an entry (no `id`) or updates one, converting to the base currency. */
export async function saveTransaction(
  bandId: string,
  userId: string,
  input: TransactionInput,
  options: { id?: string | null; source?: TransactionSource } = {},
): Promise<SaveTransactionResult> {
  if (input.releaseId) {
    const release = await prisma.release.findFirst({ where: { id: input.releaseId, bandId }, select: { id: true } });
    if (!release) return { ok: false, error: 'release' };
  }
  if (input.gigId) {
    const gig = await prisma.gig.findFirst({ where: { id: input.gigId, bandId }, select: { id: true } });
    if (!gig) return { ok: false, error: 'gig' };
  }

  const rate = input.currency === BASE_CURRENCY ? 1 : (input.rate ?? (await getExchangeRate(input.currency, BASE_CURRENCY, input.date)));
  if (rate === null) return { ok: false, error: 'rate' };

  const baseAmount = round2(input.amount * rate);
  const data = {
    kind: input.kind,
    category: input.category,
    date: new Date(`${input.date}T00:00:00Z`),
    amount: new Prisma.Decimal(input.amount),
    currency: input.currency,
    rate: new Prisma.Decimal(rate),
    baseAmount: new Prisma.Decimal(baseAmount),
    description: input.description,
    payee: input.payee,
    notes: input.notes,
    releaseId: input.releaseId,
    gigId: input.gigId,
  };

  if (options.id) {
    const { count } = await prisma.transaction.updateMany({ where: { id: options.id, bandId }, data });
    if (count === 0) return { ok: false, error: 'notFound' };
    return { ok: true, id: options.id, rate, baseAmount };
  }

  const total = await prisma.transaction.count({ where: { bandId } });
  if (total >= TRANSACTION_LIMITS.maxTransactions) return { ok: false, error: 'limit' };
  const created = await prisma.transaction.create({
    data: { ...data, bandId, source: options.source ?? 'manual', createdById: userId },
  });
  return { ok: true, id: created.id, rate, baseAmount };
}
