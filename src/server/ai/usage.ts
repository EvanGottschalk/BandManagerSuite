import {
  AI_BUDGET_CACHE_READ_WEIGHT,
  AI_BUDGET_WARNING_RATIO,
  AI_MONTHLY_TOKEN_BUDGET_PER_BAND,
  type AiTask,
} from '@config/ai';
import { prisma } from '@/server/db/client';

/** Token counts from one API response (the fields we budget on). */
export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

type UsageTotals = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };

/** Tokens counted against the budget. Cache reads are cheap, so they count at a reduced weight. */
export function budgetTokens(u: UsageTotals): number {
  return Math.round(
    u.inputTokens + u.cacheWriteTokens + u.outputTokens + u.cacheReadTokens * AI_BUDGET_CACHE_READ_WEIGHT,
  );
}

/** Start of the current budget month (UTC). */
export function monthStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export type BudgetStatus = { used: number; budget: number; ratio: number; exhausted: boolean; low: boolean };

export function budgetStatus(used: number, budget: number = AI_MONTHLY_TOKEN_BUDGET_PER_BAND): BudgetStatus {
  const ratio = budget > 0 ? used / budget : 1;
  return { used, budget, ratio, exhausted: ratio >= 1, low: ratio >= AI_BUDGET_WARNING_RATIO };
}

/** This month's usage for a band against its budget. */
export async function getBudgetStatus(bandId: string): Promise<BudgetStatus> {
  const totals = await prisma.aiUsage.aggregate({
    where: { bandId, createdAt: { gte: monthStart() } },
    _sum: { inputTokens: true, outputTokens: true, cacheReadTokens: true, cacheWriteTokens: true },
  });
  const s = totals._sum;
  return budgetStatus(
    budgetTokens({
      inputTokens: s.inputTokens ?? 0,
      outputTokens: s.outputTokens ?? 0,
      cacheReadTokens: s.cacheReadTokens ?? 0,
      cacheWriteTokens: s.cacheWriteTokens ?? 0,
    }),
  );
}

/** Records one API response's token usage. Never throws: a logging failure must not break the feature. */
export async function recordUsage(entry: {
  bandId: string;
  userId: string | null;
  task: AiTask;
  model: string;
  usage: TokenUsage;
}): Promise<void> {
  try {
    await prisma.aiUsage.create({
      data: {
        bandId: entry.bandId,
        userId: entry.userId,
        task: entry.task,
        model: entry.model,
        inputTokens: entry.usage.input_tokens,
        outputTokens: entry.usage.output_tokens,
        cacheReadTokens: entry.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: entry.usage.cache_creation_input_tokens ?? 0,
      },
    });
  } catch (error) {
    console.error('[ai] failed to record usage', error);
  }
}
