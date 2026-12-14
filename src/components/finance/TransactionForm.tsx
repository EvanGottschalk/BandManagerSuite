'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { FORM_COPY, LEDGER_COPY } from '@config/copy';
import { BASE_CURRENCY, CURRENCIES, TRANSACTION_CATEGORIES, TRANSACTION_KINDS, TRANSACTION_LIMITS } from '@config/finance';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import type { TransactionKind } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { lookupRateAction, saveTransactionAction } from '@/server/finance/actions';
import { parseMoneyInput, type TransactionFormState } from '@/server/finance/schema';
import type { TransactionView } from '@/server/finance/queries';

/** Today in the viewer's time zone, as YYYY-MM-DD. */
function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const currencyOptions: SelectOption[] = CURRENCIES.map((c) => ({ value: c, label: c }));

/** Add or edit a ledger entry. Other currencies get an exchange rate (looked up or typed). */
export function TransactionForm({
  bandId,
  transaction,
  releaseOptions,
  gigOptions,
  defaultKind,
  defaults,
  onDone,
}: {
  bandId: string;
  transaction: TransactionView | null;
  releaseOptions: SelectOption[];
  gigOptions: SelectOption[];
  defaultKind: TransactionKind;
  /** Pre-filled values for a new entry (e.g. from a gig page: the gig, its date, a category). */
  defaults?: { category?: string; date?: string; gigId?: string; currency?: string };
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveTransactionAction, {} as TransactionFormState);
  const initial = state.values ?? {
    kind: transaction?.kind ?? defaultKind,
    category: transaction?.category ?? defaults?.category ?? '',
    date: transaction?.date ?? defaults?.date ?? today(),
    amount: transaction ? String(transaction.amount) : '',
    currency: transaction?.currency ?? defaults?.currency ?? BASE_CURRENCY,
    rate: transaction && transaction.currency !== BASE_CURRENCY ? String(transaction.rate) : '',
    description: transaction?.description ?? '',
    payee: transaction?.payee ?? '',
    notes: transaction?.notes ?? '',
    releaseId: transaction?.releaseId ?? '',
    gigId: transaction?.gigId ?? defaults?.gigId ?? '',
  };
  const errors = state.fieldErrors ?? {};

  // Fields that change other fields are controlled.
  const [kind, setKind] = useState<TransactionKind>(initial.kind as TransactionKind);
  const [category, setCategory] = useState(initial.category);
  const [currency, setCurrency] = useState(initial.currency);
  const [date, setDate] = useState(initial.date);
  const [amount, setAmount] = useState(initial.amount);
  const [rate, setRate] = useState(initial.rate);
  const [rateError, setRateError] = useState<string | null>(null);
  const [looking, startLookup] = useTransition();

  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  const categories = TRANSACTION_CATEGORIES[kind];
  const foreign = currency !== BASE_CURRENCY;
  const amountValue = parseMoneyInput(amount);
  const rateValue = Number(rate);
  const converted =
    foreign && Number.isFinite(amountValue) && amountValue > 0 && rate && rateValue > 0
      ? formatMoney(amountValue * rateValue, BASE_CURRENCY)
      : null;

  function lookup() {
    setRateError(null);
    startLookup(async () => {
      const result = await lookupRateAction(bandId, currency, date);
      if (result.ok) setRate(String(result.rate));
      else setRateError(result.error);
    });
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {transaction && <input type="hidden" name="transactionId" value={transaction.id} />}
      <input type="hidden" name="kind" value={kind} />

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{LEDGER_COPY.kindLabel}</legend>
        <div className="flex gap-1 self-start rounded-full border border-line p-1">
          {TRANSACTION_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={k.id === kind}
              onClick={() => {
                setKind(k.id);
                setCategory('');
              }}
              className={cn(
                'h-8 flex-1 cursor-pointer rounded-full px-4 text-sm font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple',
                k.id === kind ? 'bg-purple-soft text-fg' : 'text-fg-muted hover:text-fg',
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
      </fieldset>

      <TextField
        name="description"
        required
        autoFocus
        maxLength={TRANSACTION_LIMITS.descriptionMaxLength}
        label={LEDGER_COPY.descriptionLabel}
        placeholder={LEDGER_COPY.descriptionPlaceholder}
        defaultValue={initial.description}
        error={errors.description}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          name="category"
          label={LEDGER_COPY.categoryLabel}
          options={[{ value: '', label: LEDGER_COPY.categoryLabel }, ...categories.map((c) => ({ value: c.id, label: c.label }))]}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          error={errors.category}
        />
        <TextField
          name="date"
          type="date"
          required
          label={LEDGER_COPY.dateLabel}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          error={errors.date}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
        <TextField
          name="amount"
          inputMode="decimal"
          required
          label={LEDGER_COPY.amountLabel}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={errors.amount}
          hint={converted ? LEDGER_COPY.converted(converted) : undefined}
        />
        <SelectField
          name="currency"
          label={LEDGER_COPY.currencyLabel}
          options={currencyOptions}
          value={currency}
          onChange={(e) => {
            setCurrency(e.target.value);
            setRate('');
            setRateError(null);
          }}
          error={errors.currency}
        />
      </div>

      {foreign ? (
        <div className="flex items-end gap-3">
          <TextField
            name="rate"
            inputMode="decimal"
            className="flex-1"
            label={LEDGER_COPY.rateLabel(currency, BASE_CURRENCY)}
            labelAside={FORM_COPY.optional}
            hint={LEDGER_COPY.rateHint}
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            error={errors.rate ?? rateError ?? undefined}
          />
          <Button variant="secondary" onClick={lookup} disabled={looking || !date} className="mb-6">
            {looking ? <ThreeDotLoader label={LEDGER_COPY.lookingUp} /> : LEDGER_COPY.lookupRate}
          </Button>
        </div>
      ) : (
        <input type="hidden" name="rate" value="" />
      )}

      <TextField
        name="payee"
        maxLength={TRANSACTION_LIMITS.payeeMaxLength}
        label={LEDGER_COPY.payeeLabel[kind]}
        labelAside={FORM_COPY.optional}
        defaultValue={initial.payee}
        error={errors.payee}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          name="releaseId"
          label={LEDGER_COPY.releaseLabel}
          labelAside={FORM_COPY.optional}
          options={[{ value: '', label: LEDGER_COPY.noRelease }, ...releaseOptions]}
          defaultValue={initial.releaseId}
          error={errors.releaseId}
        />
        <SelectField
          name="gigId"
          label={LEDGER_COPY.gigLabel}
          labelAside={FORM_COPY.optional}
          options={[{ value: '', label: LEDGER_COPY.noGig }, ...gigOptions]}
          defaultValue={initial.gigId}
          error={errors.gigId}
        />
      </div>

      <TextArea
        name="notes"
        rows={PROFILE_TEXTAREA_ROWS.memberBio}
        maxLength={TRANSACTION_LIMITS.notesMaxLength}
        label={LEDGER_COPY.notesLabel}
        labelAside={FORM_COPY.optional}
        defaultValue={initial.notes}
        error={errors.notes}
      />

      {transaction?.source === 'import' && <p className="text-xs text-fg-subtle">{LEDGER_COPY.importedHint}</p>}
      {state.formError && <Notice tone="danger">{state.formError}</Notice>}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          {FORM_COPY.cancel}
        </Button>
        <Button type="submit" disabled={pending} className="sm:min-w-28">
          {pending ? <ThreeDotLoader className="text-on-purple" label={FORM_COPY.saving} /> : FORM_COPY.save}
        </Button>
      </div>
    </form>
  );
}
