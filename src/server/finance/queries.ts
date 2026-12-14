import { LEDGER_PAGE_SIZE } from '@config/finance';
import type { Prisma, TransactionKind, TransactionSource } from '@/generated/prisma/client';
import { categoryLabel, type MoneyInput } from '@/lib/finance/summary';
import { sanitizeAssumptions, type ProjectionAssumptions } from '@/lib/finance/projection';
import { prisma } from '@/server/db/client';
import { gigOptionLabel } from '@/server/gigs/queries';

// Reads for the Costs & Revenue pages and the AI tools. Every query is scoped to one band.

const day = (date: Date) => date.toISOString().slice(0, 10);
const utcDay = (value: string) => new Date(`${value}T00:00:00Z`);

/** Every entry since a day (YYYY-MM-DD; null = all), as plain numbers in the base currency. */
export async function loadMoneyInputs(bandId: string, since: string | null): Promise<MoneyInput[]> {
  const rows = await prisma.transaction.findMany({
    where: { bandId, ...(since ? { date: { gte: utcDay(since) } } : {}) },
    select: { kind: true, category: true, date: true, baseAmount: true, releaseId: true, gigId: true },
  });
  return rows.map((r) => ({
    kind: r.kind,
    category: r.category,
    date: day(r.date),
    amount: Number(r.baseAmount),
    releaseId: r.releaseId,
    gigId: r.gigId,
  }));
}

/** Date of the band's earliest entry (YYYY-MM-DD), or null if there are none. */
export async function firstTransactionDate(bandId: string): Promise<string | null> {
  const first = await prisma.transaction.findFirst({ where: { bandId }, orderBy: { date: 'asc' }, select: { date: true } });
  return first ? day(first.date) : null;
}

export type LedgerFilters = {
  kind: TransactionKind | null;
  category: string | null;
  releaseId: string | null;
  gigId?: string | null;
  since: string | null; // YYYY-MM-DD
  query: string | null;
};

export type TransactionView = {
  id: string;
  kind: TransactionKind;
  category: string;
  categoryLabel: string;
  date: string; // YYYY-MM-DD
  amount: number;
  currency: string;
  rate: number;
  baseAmount: number;
  description: string;
  payee: string | null;
  notes: string | null;
  releaseId: string | null;
  releaseTitle: string | null;
  gigId: string | null;
  gigLabel: string | null;
  source: TransactionSource;
};

function ledgerWhere(bandId: string, f: LedgerFilters): Prisma.TransactionWhereInput {
  return {
    bandId,
    ...(f.kind ? { kind: f.kind } : {}),
    ...(f.category ? { category: f.category } : {}),
    ...(f.releaseId ? { releaseId: f.releaseId } : {}),
    ...(f.gigId ? { gigId: f.gigId } : {}),
    ...(f.since ? { date: { gte: utcDay(f.since) } } : {}),
    ...(f.query
      ? {
          OR: [
            { description: { contains: f.query, mode: 'insensitive' } },
            { payee: { contains: f.query, mode: 'insensitive' } },
            { notes: { contains: f.query, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

/** One page of the ledger (newest first), with the totals for everything matching the filters. */
export async function listTransactions(bandId: string, filters: LedgerFilters, page: number) {
  const where = ledgerWhere(bandId, filters);
  const [rows, count, sums] = await Promise.all([
    prisma.transaction.findMany({
      where,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * LEDGER_PAGE_SIZE,
      take: LEDGER_PAGE_SIZE,
      include: {
        release: { select: { title: true } },
        gig: { select: { title: true, date: true, venue: { select: { name: true } } } },
      },
    }),
    prisma.transaction.count({ where }),
    prisma.transaction.groupBy({ by: ['kind'], where, _sum: { baseAmount: true } }),
  ]);
  const sum = (kind: TransactionKind) => Number(sums.find((s) => s.kind === kind)?._sum.baseAmount ?? 0);
  const items: TransactionView[] = rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    category: r.category,
    categoryLabel: categoryLabel(r.kind, r.category),
    date: day(r.date),
    amount: Number(r.amount),
    currency: r.currency,
    rate: Number(r.rate),
    baseAmount: Number(r.baseAmount),
    description: r.description,
    payee: r.payee,
    notes: r.notes,
    releaseId: r.releaseId,
    releaseTitle: r.release?.title ?? null,
    gigId: r.gigId,
    gigLabel: r.gig ? gigOptionLabel(r.gig.title, r.gig.venue?.name ?? null, r.gig.date) : null,
    source: r.source,
  }));
  return { items, count, totals: { revenue: sum('revenue'), expense: sum('expense') } };
}

/** Releases for the ledger's release picker and filter. */
export async function listReleaseOptions(bandId: string) {
  return prisma.release.findMany({
    where: { bandId },
    orderBy: [{ releaseDate: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
    select: { id: true, title: true },
  });
}

export type ScenarioView = { id: string; name: string; assumptions: ProjectionAssumptions; updatedAt: string };

/** Saved Projections scenarios, most recently changed first. */
export async function listProjections(bandId: string): Promise<ScenarioView[]> {
  const rows = await prisma.projection.findMany({ where: { bandId }, orderBy: { updatedAt: 'desc' } });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    assumptions: sanitizeAssumptions(r.assumptions),
    updatedAt: r.updatedAt.toISOString(),
  }));
}
