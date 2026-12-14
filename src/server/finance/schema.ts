import { z } from 'zod';
import { VALIDATION_COPY } from '@config/copy';
import {
  CURRENCIES,
  PROJECTION_LIMITS,
  TRANSACTION_CATEGORIES,
  TRANSACTION_KINDS,
  TRANSACTION_LIMITS,
} from '@config/finance';
import type { TransactionKind } from '@/generated/prisma/enums';
import { optionalText } from '@/server/forms';

const kinds = TRANSACTION_KINDS.map((k) => k.id) as [TransactionKind, ...TransactionKind[]];
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** "1,234.50", "$12", " 3.5 " → number; anything else → NaN. */
export function parseMoneyInput(text: string): number {
  const cleaned = text.replace(/[\s,$€£¥]/g, '');
  return cleaned === '' ? NaN : Number(cleaned);
}

export const transactionFormSchema = z
  .object({
    kind: z.enum(kinds),
    category: z.string().trim(),
    date: z
      .string()
      .trim()
      .refine((v) => DAY_PATTERN.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), VALIDATION_COPY.invalidDate),
    amount: z
      .string()
      .transform(parseMoneyInput)
      .refine((n) => Number.isFinite(n) && n > 0 && n <= TRANSACTION_LIMITS.maxAmount, VALIDATION_COPY.invalidAmount)
      .transform((n) => Math.round(n * 100) / 100),
    currency: z.enum(CURRENCIES),
    rate: z
      .string()
      .trim()
      .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) > 0), VALIDATION_COPY.invalidRate)
      .transform((v) => (v === '' ? null : Number(Number(v).toFixed(TRANSACTION_LIMITS.rateMaxDecimals)))),
    description: z
      .string()
      .trim()
      .min(1, VALIDATION_COPY.descriptionRequired)
      .max(TRANSACTION_LIMITS.descriptionMaxLength, VALIDATION_COPY.tooLong),
    payee: optionalText(TRANSACTION_LIMITS.payeeMaxLength),
    notes: optionalText(TRANSACTION_LIMITS.notesMaxLength),
    releaseId: z.string().trim().transform((v) => v || null),
    gigId: z.string().trim().transform((v) => v || null),
  })
  .refine((v) => TRANSACTION_CATEGORIES[v.kind].some((c) => c.id === v.category), {
    message: VALIDATION_COPY.categoryRequired,
    path: ['category'],
  });

export type TransactionInput = z.infer<typeof transactionFormSchema>;

export const TRANSACTION_FORM_FIELDS = [
  'kind',
  'category',
  'date',
  'amount',
  'currency',
  'rate',
  'description',
  'payee',
  'notes',
  'releaseId',
  'gigId',
] as const;
export type TransactionFormField = (typeof TRANSACTION_FORM_FIELDS)[number];

export type TransactionFormState = {
  fieldErrors?: Partial<Record<TransactionFormField, string>>;
  formError?: string;
  values?: Record<TransactionFormField, string>;
  savedAt?: number;
};

export const projectionNameSchema = z
  .string()
  .trim()
  .min(1, VALIDATION_COPY.nameRequired)
  .max(PROJECTION_LIMITS.nameMaxLength, VALIDATION_COPY.tooLong);
