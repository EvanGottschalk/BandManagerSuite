'use client';

import { Pencil, Plus, ReceiptText, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { GIG_ROUTE_PREFIX } from '@config/gigs';
import { useCallback, useState, useTransition } from 'react';
import { FINANCE_COPY, LEDGER_COPY } from '@config/copy';
import {
  BASE_CURRENCY,
  FINANCE_RANGES,
  LEDGER_PARAMS,
  TRANSACTION_CATEGORIES,
  TRANSACTION_KINDS,
  type FinanceRangeId,
} from '@config/finance';
import { ICON_SIZE } from '@config/ui_config';
import type { TransactionKind } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { StatTile } from '@/components/ui/StatTile';
import { TextField } from '@/components/ui/TextField';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { cn } from '@/lib/cn';
import { formatDay, formatMoney, formatNumber } from '@/lib/format';
import { deleteTransactionAction } from '@/server/finance/actions';
import type { TransactionView } from '@/server/finance/queries';
import { TransactionForm } from './TransactionForm';

export type LedgerFilterValues = {
  kind: TransactionKind | null;
  category: string | null;
  releaseId: string | null;
  gigId: string | null;
  rangeId: FinanceRangeId;
  query: string;
};

const PAGE_RESET = [LEDGER_PARAMS.page];
const dayDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** The ledger: filters in the URL, totals for the filtered entries, a paged list, add/edit/delete. */
export function LedgerView({
  bandId,
  readOnly,
  hasAny,
  items,
  count,
  totals,
  page,
  pages,
  filters,
  releaseOptions,
  gigOptions,
}: {
  bandId: string;
  readOnly: boolean;
  hasAny: boolean;
  items: TransactionView[];
  count: number;
  totals: { revenue: number; expense: number };
  page: number;
  pages: number;
  filters: LedgerFilterValues;
  releaseOptions: SelectOption[];
  gigOptions: SelectOption[];
}) {
  const { setParams, pending } = useQueryParams();
  const [editing, setEditing] = useState<TransactionView | 'new' | null>(null);
  const [search, setSearch] = useState(filters.query);
  const close = useCallback(() => setEditing(null), []);

  const filtered = Boolean(filters.kind || filters.category || filters.releaseId || filters.gigId || filters.query);
  const money = (n: number) => formatMoney(n, BASE_CURRENCY);
  const categoryOptions: SelectOption[] = filters.kind
    ? TRANSACTION_CATEGORIES[filters.kind].map((c) => ({ value: c.id, label: c.label }))
    : [];

  const form = editing && (
    <Modal
      open
      onOpenChange={(open) => !open && close()}
      title={editing === 'new' ? LEDGER_COPY.dialogAddTitle : LEDGER_COPY.dialogEditTitle}
    >
      <TransactionForm
        bandId={bandId}
        transaction={editing === 'new' ? null : editing}
        releaseOptions={releaseOptions}
        gigOptions={gigOptions}
        defaultKind={filters.kind ?? TRANSACTION_KINDS[0]!.id}
        defaults={filters.gigId ? { gigId: filters.gigId } : undefined}
        onDone={close}
      />
    </Modal>
  );

  if (!hasAny) {
    return (
      <Card>
        <EmptyState
          icon={ReceiptText}
          title={LEDGER_COPY.emptyTitle}
          actions={
            !readOnly && (
              <Button onClick={() => setEditing('new')}>
                <Plus size={ICON_SIZE.button} />
                {LEDGER_COPY.add}
              </Button>
            )
          }
        >
          <p>{LEDGER_COPY.emptyBody}</p>
        </EmptyState>
        {form}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6" aria-busy={pending || undefined}>
      {/* Filters: one row above the list. */}
      <div className="flex flex-wrap items-end gap-3">
        <fieldset className="flex flex-col">
          <legend className="mb-1.5 text-sm font-medium">{LEDGER_COPY.kindFilterLabel}</legend>
          <div className="flex gap-1 rounded-full border border-line p-1">
            {[{ id: null, label: LEDGER_COPY.allKinds }, ...TRANSACTION_KINDS.map((k) => ({ id: k.id, label: k.plural }))].map(
              (k) => (
                <button
                  key={k.id ?? 'all'}
                  type="button"
                  aria-pressed={filters.kind === k.id}
                  onClick={() => setParams({ [LEDGER_PARAMS.kind]: k.id, [LEDGER_PARAMS.category]: null }, PAGE_RESET)}
                  className={cn(
                    'h-8 cursor-pointer rounded-full px-3.5 text-sm font-medium transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple',
                    filters.kind === k.id ? 'bg-purple-soft text-fg' : 'text-fg-muted hover:text-fg',
                  )}
                >
                  {k.label}
                </button>
              ),
            )}
          </div>
        </fieldset>
        {filters.kind && (
          <SelectField
            label={LEDGER_COPY.categoryFilter}
            options={[{ value: '', label: LEDGER_COPY.allCategories }, ...categoryOptions]}
            value={filters.category ?? ''}
            onChange={(e) => setParams({ [LEDGER_PARAMS.category]: e.target.value }, PAGE_RESET)}
            className="w-52"
          />
        )}
        {releaseOptions.length > 0 && (
          <SelectField
            label={LEDGER_COPY.releaseFilter}
            options={[{ value: '', label: LEDGER_COPY.allReleases }, ...releaseOptions]}
            value={filters.releaseId ?? ''}
            onChange={(e) => setParams({ [LEDGER_PARAMS.release]: e.target.value }, PAGE_RESET)}
            className="w-52"
          />
        )}
        {gigOptions.length > 0 && (
          <SelectField
            label={LEDGER_COPY.gigFilter}
            options={[{ value: '', label: LEDGER_COPY.allGigs }, ...gigOptions]}
            value={filters.gigId ?? ''}
            onChange={(e) => setParams({ [LEDGER_PARAMS.gig]: e.target.value }, PAGE_RESET)}
            className="w-56"
          />
        )}
        <SelectField
          label={LEDGER_COPY.rangeLabel}
          options={FINANCE_RANGES.map((r) => ({ value: r.id, label: r.label }))}
          value={filters.rangeId}
          onChange={(e) => setParams({ [LEDGER_PARAMS.range]: e.target.value }, PAGE_RESET)}
          className="w-40"
        />
        <form
          role="search"
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setParams({ [LEDGER_PARAMS.query]: search.trim() }, PAGE_RESET);
          }}
        >
          <TextField
            type="search"
            label={LEDGER_COPY.searchLabel}
            placeholder={LEDGER_COPY.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-60"
          />
          <Button type="submit" variant="secondary" aria-label={LEDGER_COPY.searchLabel} className="mb-px size-11 px-0">
            <Search size={ICON_SIZE.button} />
          </Button>
        </form>
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            className="mb-1.5"
            onClick={() => {
              setSearch('');
              setParams(
                {
                  [LEDGER_PARAMS.kind]: null,
                  [LEDGER_PARAMS.category]: null,
                  [LEDGER_PARAMS.release]: null,
                  [LEDGER_PARAMS.gig]: null,
                  [LEDGER_PARAMS.query]: null,
                },
                PAGE_RESET,
              );
            }}
          >
            {LEDGER_COPY.clearFilters}
          </Button>
        )}
        {!readOnly && (
          <Button className="ml-auto" onClick={() => setEditing('new')}>
            <Plus size={ICON_SIZE.button} />
            {LEDGER_COPY.add}
          </Button>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={FINANCE_COPY.revenue} value={money(totals.revenue)} />
        <StatTile label={FINANCE_COPY.expenses} value={money(totals.expense)} />
        <StatTile label={FINANCE_COPY.net} value={money(totals.revenue - totals.expense)} />
        <StatTile label={FINANCE_COPY.entriesLabel} value={formatNumber(count)} />
      </dl>

      <Card className="p-0 sm:p-0">
        {items.length === 0 ? (
          <p className="p-6 text-sm text-fg-muted">{LEDGER_COPY.noMatches}</p>
        ) : (
          <>
            {/* Desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-fg-subtle">
                  <tr className="border-b border-line">
                    <th scope="col" className="px-5 py-3 font-medium">{LEDGER_COPY.columns.date}</th>
                    <th scope="col" className="px-3 py-3 font-medium">{LEDGER_COPY.columns.description}</th>
                    <th scope="col" className="px-3 py-3 font-medium">{LEDGER_COPY.columns.category}</th>
                    <th scope="col" className="px-3 py-3 font-medium">{LEDGER_COPY.columns.release}</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">{LEDGER_COPY.columns.amount}</th>
                    {!readOnly && (
                      <th scope="col" className="px-5 py-3">
                        <span className="sr-only">{LEDGER_COPY.columns.actions}</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items.map((t) => (
                    <tr key={t.id} className="border-b border-line/60 last:border-0">
                      <td className="px-5 py-3 whitespace-nowrap text-fg-muted">{formatDay(dayDate(t.date))}</td>
                      <td className="max-w-80 px-3 py-3">
                        <Description t={t} />
                      </td>
                      <td className="px-3 py-3 text-fg-muted">{t.categoryLabel}</td>
                      <td className="max-w-48 truncate px-3 py-3 text-fg-muted">{t.releaseTitle ?? ''}</td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <Amount t={t} />
                      </td>
                      {!readOnly && (
                        <td className="px-5 py-2 text-right whitespace-nowrap">
                          <RowActions bandId={bandId} t={t} onEdit={() => setEditing(t)} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phones: list */}
            <ul className="divide-y divide-line md:hidden">
              {items.map((t) => (
                <li key={t.id} className="flex flex-col gap-1.5 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <Description t={t} />
                    <Amount t={t} />
                  </div>
                  <p className="text-xs text-fg-subtle">
                    {[formatDay(dayDate(t.date)), t.categoryLabel, t.releaseTitle].filter(Boolean).join(' · ')}
                  </p>
                  {!readOnly && (
                    <div className="-ml-2">
                      <RowActions bandId={bandId} t={t} onEdit={() => setEditing(t)} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label={LEDGER_COPY.pageOf(page, pages)}>
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setParams({ [LEDGER_PARAMS.page]: page > 2 ? String(page - 1) : null })}>
            {LEDGER_COPY.newer}
          </Button>
          <span className="text-fg-muted">{LEDGER_COPY.pageOf(page, pages)}</span>
          <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setParams({ [LEDGER_PARAMS.page]: String(page + 1) })}>
            {LEDGER_COPY.older}
          </Button>
        </nav>
      )}

      <p className="text-xs text-fg-subtle">{FINANCE_COPY.currencyNote(BASE_CURRENCY)}</p>
      {form}
    </div>
  );
}

function Description({ t }: { t: TransactionView }) {
  const badge = LEDGER_COPY.sources[t.source];
  return (
    <div className="min-w-0">
      <p className="truncate font-medium" title={t.description}>
        {t.description}
      </p>
      {(t.payee || badge) && (
        <p className="truncate text-xs text-fg-subtle">{[t.payee, badge].filter(Boolean).join(' · ')}</p>
      )}
      {t.gigId && t.gigLabel && (
        <Link href={`${GIG_ROUTE_PREFIX}/${t.gigId}`} className="block truncate text-xs text-fg-muted hover:text-fg hover:underline">
          {LEDGER_COPY.gigLine(t.gigLabel)}
        </Link>
      )}
    </div>
  );
}

function Amount({ t }: { t: TransactionView }) {
  return (
    <div className="shrink-0 text-right">
      <p className={cn('font-semibold tabular-nums', t.kind === 'revenue' && 'text-green')}>
        {LEDGER_COPY.signedAmount(t.kind, formatMoney(t.baseAmount, BASE_CURRENCY))}
      </p>
      {t.currency !== BASE_CURRENCY && (
        <p className="text-xs text-fg-subtle tabular-nums">{formatMoney(t.amount, t.currency)}</p>
      )}
    </div>
  );
}

function RowActions({ bandId, t, onEdit }: { bandId: string; t: TransactionView; onEdit: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    startTransition(async () => {
      const result = await deleteTransactionAction(bandId, t.id);
      if (!result.ok) setError(result.error);
      setConfirming(false);
    });
  }

  return (
    <div className="inline-flex items-center gap-1">
      <Button variant="ghost" size="sm" onClick={onEdit} aria-label={LEDGER_COPY.editLabel(t.description)}>
        <Pencil size={ICON_SIZE.button} />
      </Button>
      {confirming ? (
        <Button variant="danger" size="sm" onClick={remove} onBlur={() => setConfirming(false)} disabled={pending} autoFocus>
          {LEDGER_COPY.confirmRemove}
        </Button>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} aria-label={LEDGER_COPY.removeLabel(t.description)}>
          <Trash2 size={ICON_SIZE.button} />
        </Button>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
