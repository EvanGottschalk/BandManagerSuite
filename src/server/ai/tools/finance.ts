import { z } from 'zod';
import { AI_CHAT_LIMITS, AI_CONTEXT_LIMITS } from '@config/ai';
import { TOOL_DESCRIPTIONS, TOOL_FIELD_DESCRIPTIONS as F, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import {
  BASE_CURRENCY,
  CURRENCIES,
  PROJECTION_FIELDS,
  TRANSACTION_CATEGORIES,
  TRANSACTION_KINDS,
  TRANSACTION_LIMITS,
  type ProjectionFieldId,
} from '@config/finance';
import type { TransactionKind } from '@/generated/prisma/enums';
import { defaultAssumptions, runProjection, sanitizeAssumptions } from '@/lib/finance/projection';
import { categoryLabel, monthStart, round2, summarizeMoney } from '@/lib/finance/summary';
import { normalizeTitle } from '@/lib/music/importer';
import { monthsBack } from '@/lib/music/stats';
import { roleAtLeast } from '@/server/auth/access';
import { prisma } from '@/server/db/client';
import { listProjections, loadMoneyInputs } from '@/server/finance/queries';
import { saveTransaction } from '@/server/finance/transactions';
import { defineTool } from './types';

// Costs & Revenue tools (Phase 4): a money summary, projections, and adding ledger entries.

const kinds = TRANSACTION_KINDS.map((k) => k.id) as [TransactionKind, ...TransactionKind[]];
const allCategoryIds = [...new Set(Object.values(TRANSACTION_CATEGORIES).flatMap((list) => list.map((c) => c.id)))] as [
  string,
  ...string[],
];
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const getFinancialSummaryTool = defineTool({
  name: 'get_financial_summary',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_financial_summary,
  schema: z.object({
    months: z.number().int().min(1).max(AI_CONTEXT_LIMITS.financeMonthsMax).optional().describe(F.months),
  }),
  run: async (ctx, input) => {
    const now = new Date();
    const months = monthsBack(input.months ?? AI_CONTEXT_LIMITS.financeMonthsDefault, now);
    const since = monthStart(months);
    const [rows, releases, largest] = await Promise.all([
      loadMoneyInputs(ctx.bandId, since),
      prisma.release.findMany({ where: { bandId: ctx.bandId }, select: { id: true, title: true } }),
      prisma.transaction.findMany({
        where: { bandId: ctx.bandId, ...(since ? { date: { gte: new Date(`${since}T00:00:00Z`) } } : {}) },
        orderBy: { baseAmount: 'desc' },
        take: AI_CONTEXT_LIMITS.largestEntries,
        select: { date: true, kind: true, category: true, description: true, baseAmount: true },
      }),
    ]);
    const summary = summarizeMoney(rows, months);
    const period = { from: months[0], to: months[months.length - 1] };
    if (summary.count === 0) return { status: 'ok', data: { period, currency: BASE_CURRENCY, note: TOOL_RESULT_TEXT.noMoneyForPeriod } };

    const title = new Map(releases.map((r) => [r.id, r.title]));
    return {
      status: 'ok',
      data: {
        period,
        currency: BASE_CURRENCY,
        entries: summary.count,
        totals: { revenue: summary.revenue, expenses: summary.expenses, net: summary.net },
        byMonth: summary.byMonth
          .filter((m) => m.revenue || m.expense)
          .map((m) => ({ month: m.month, revenue: m.revenue, expenses: m.expense, net: m.net })),
        expensesByCategory: summary.byCategory.expense.map((c) => ({ category: c.label, total: c.value })),
        revenueByCategory: summary.byCategory.revenue.map((c) => ({ category: c.label, total: c.value })),
        revenueByRelease: summary.byRelease.map((r) => ({ release: title.get(r.releaseId) ?? r.releaseId, total: r.value })),
        largestEntries: largest.map((t) => ({
          date: t.date.toISOString().slice(0, 10),
          kind: t.kind,
          category: categoryLabel(t.kind, t.category),
          description: t.description,
          amount: Number(t.baseAmount),
        })),
      },
    };
  },
});

const projectionChanges = z
  .object(
    Object.fromEntries(
      PROJECTION_FIELDS.map((f) => [f.id, z.number().min(f.min).max(f.max).optional().describe(`${f.label} (${f.format})`)]),
    ) as Record<ProjectionFieldId, z.ZodOptional<z.ZodNumber>>,
  )
  .partial();

export const runProjectionTool = defineTool({
  name: 'run_projection',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.run_projection,
  schema: z.object({
    scenario: z.string().trim().max(AI_CONTEXT_LIMITS.scenarioNameMaxChars).optional().describe(F.scenario),
    changes: projectionChanges.optional().describe(F.projectionChanges),
  }),
  run: async (ctx, input) => {
    const scenarios = await listProjections(ctx.bandId);
    let base = defaultAssumptions();
    let baseName: string | null = null;
    if (input.scenario) {
      const key = normalizeTitle(input.scenario);
      const found = scenarios.find((s) => s.id === input.scenario || normalizeTitle(s.name) === key);
      if (!found) {
        return {
          status: 'error',
          data: { message: TOOL_RESULT_TEXT.scenarioNotFound, saved: scenarios.slice(0, AI_CONTEXT_LIMITS.scenariosListed).map((s) => s.name) },
        };
      }
      base = found.assumptions;
      baseName = found.name;
    }
    const assumptions = sanitizeAssumptions(input.changes ?? {}, base);
    const startMonth = monthsBack(1)[0]!;
    const result = runProjection(assumptions, startMonth);
    const milestones = result.months
      .filter((m) => m.index === 1 || m.index % AI_CONTEXT_LIMITS.projectionMilestoneEvery === 0 || m.index === result.months.length)
      .map((m) => ({
        month: m.month,
        monthNumber: m.index,
        listeners: Math.round(m.fans),
        revenue: round2(m.revenue),
        costs: round2(m.costs),
        net: round2(m.net),
        runningTotal: round2(m.cumulative),
      }));
    return {
      status: 'ok',
      data: {
        basedOn: baseName ?? TOOL_RESULT_TEXT.defaultScenario,
        currency: BASE_CURRENCY,
        assumptions,
        results: {
          breakEvenMonth: result.breakEvenMonth,
          firstProfitableMonth: result.firstProfitableMonth,
          totalRevenue: round2(result.totalRevenue),
          totalCosts: round2(result.totalCosts),
          totalNet: round2(result.totalNet),
          listenersAtEnd: Math.round(result.endFans),
          monthlyNetAtEnd: round2(result.endMonthlyNet),
        },
        milestones,
        savedScenarios: scenarios.slice(0, AI_CONTEXT_LIMITS.scenariosListed).map((s) => s.name),
      },
    };
  },
});

export const addTransactionTool = defineTool({
  name: 'add_transaction',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.add_transaction,
  schema: z.object({
    kind: z.enum(kinds).describe(F.transactionKind),
    category: z.enum(allCategoryIds).describe(F.transactionCategory),
    amount: z.number().positive().max(TRANSACTION_LIMITS.maxAmount).describe(F.amount),
    currency: z.enum(CURRENCIES).optional().describe(F.currency),
    date: z
      .string()
      .regex(DAY_PATTERN)
      .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)))
      .describe(F.date),
    description: z.string().trim().min(1).max(TRANSACTION_LIMITS.descriptionMaxLength).describe(F.description),
    payee: z.string().trim().max(TRANSACTION_LIMITS.payeeMaxLength).optional().describe(F.payee),
    release: z.string().trim().optional().describe(F.release),
    gigId: z.string().trim().max(AI_CHAT_LIMITS.idMaxChars).optional().describe(F.gigId),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    if (!TRANSACTION_CATEGORIES[input.kind].some((c) => c.id === input.category)) {
      return {
        status: 'error',
        data: { message: TOOL_RESULT_TEXT.categoryMismatch, categories: TRANSACTION_CATEGORIES[input.kind].map((c) => c.id) },
      };
    }
    let releaseId: string | null = null;
    if (input.release) {
      const key = normalizeTitle(input.release);
      const releases = await prisma.release.findMany({ where: { bandId: ctx.bandId }, select: { id: true, title: true } });
      const found = releases.find((r) => r.id === input.release || normalizeTitle(r.title) === key);
      if (!found) return { status: 'error', data: TOOL_RESULT_TEXT.releaseNotFound };
      releaseId = found.id;
    }
    const saved = await saveTransaction(
      ctx.bandId,
      ctx.userId,
      {
        kind: input.kind,
        category: input.category,
        date: input.date,
        amount: round2(input.amount),
        currency: input.currency ?? BASE_CURRENCY,
        rate: null,
        description: input.description,
        payee: input.payee || null,
        notes: null,
        releaseId,
        gigId: input.gigId || null,
      },
      { source: 'ai' },
    );
    if (!saved.ok) {
      const message = {
        rate: TOOL_RESULT_TEXT.rateUnavailable,
        limit: TOOL_RESULT_TEXT.transactionLimit,
        gig: TOOL_RESULT_TEXT.gigNotFound,
      }[saved.error as 'rate' | 'limit' | 'gig'];
      return { status: 'error', data: message ?? TOOL_RESULT_TEXT.failed };
    }
    return {
      status: 'ok',
      data: { saved: true, id: saved.id, amountInBaseCurrency: saved.baseAmount, currency: BASE_CURRENCY },
    };
  },
});
