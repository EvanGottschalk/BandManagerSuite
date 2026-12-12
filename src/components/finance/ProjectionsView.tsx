'use client';

import { Bot, RotateCcw, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import { MANAGER_PROMPT_PARAM } from '@config/ai';
import { PROJECTION_COPY } from '@config/copy';
import {
  FINANCE_CHART_SLOTS,
  PROJECTION_FIELDS,
  PROJECTION_GROUPS,
  PROJECTION_LIMITS,
  PROJECTION_TABLE_MONTHS,
  type ProjectionField,
} from '@config/finance';
import { ICON_SIZE } from '@config/ui_config';
import {
  ChartTable,
  Legend,
  MonthlyLines,
  StackedMonthlyBars,
  seriesColor,
  type MonthRow,
  type Series,
  type ValueFormat,
} from '@/components/music/charts/Charts';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { ChartCard, StatTile } from '@/components/ui/StatTile';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import {
  defaultAssumptions,
  runProjection,
  sanitizeAssumptions,
  type ProjectionAssumptions,
  type ProjectionResult,
} from '@/lib/finance/projection';
import { formatMoney, formatMonth, formatNumber } from '@/lib/format';
import { getNavSection } from '@/lib/navigation';
import { deleteProjectionAction, saveProjectionAction } from '@/server/finance/actions';
import type { ProjectionBaseline } from '@/server/finance/baseline';
import type { ScenarioView } from '@/server/finance/queries';

const MANAGER_HREF = getNavSection('manager').href;
const CURRENT_KEY = 'current';
const UNSAVED = '';

type Message = { tone: 'success' | 'info' | 'danger'; text: string };

/** One field's value as text, e.g. "$1.50", "4%", "1,200". */
function formatField(field: ProjectionField, value: number, currency: string): string {
  if (field.format === 'money') return formatMoney(value, currency, true);
  if (field.format === 'percent') return PROJECTION_COPY.percent(String(value));
  if (field.format === 'count') return formatNumber(value);
  return String(value);
}

function breakEvenText(result: ProjectionResult): string {
  const month = result.breakEvenMonth;
  if (month === null) return PROJECTION_COPY.never;
  if (month === 1) return PROJECTION_COPY.breakEvenNow;
  return PROJECTION_COPY.breakEvenValue(month, formatMonth(result.months[month - 1]!.month, 'long'));
}

/** Projections: sliders for every assumption, live results, saved scenarios, and comparison. */
export function ProjectionsView({
  bandId,
  readOnly,
  scenarios,
  baseline,
  startMonth,
  currency,
}: {
  bandId: string;
  readOnly: boolean;
  scenarios: ScenarioView[];
  baseline: ProjectionBaseline;
  startMonth: string; // YYYY-MM (the projection starts the month after)
  currency: string;
}) {
  const [assumptions, setAssumptions] = useState<ProjectionAssumptions>(defaultAssumptions);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [compareSlots, setCompareSlots] = useState<(string | null)[]>([]);
  const [message, setMessage] = useState<Message | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const money: ValueFormat = { kind: 'money', currency };

  const result = useMemo(() => runProjection(assumptions, startMonth), [assumptions, startMonth]);
  const compared = useMemo(
    () =>
      compareSlots.flatMap((id, index) => {
        const scenario = id ? scenarios.find((s) => s.id === id) : undefined;
        return scenario && scenario.id !== selectedId
          ? [{ scenario, slot: index + 1, result: runProjection(scenario.assumptions, startMonth) }]
          : [];
      }),
    [compareSlots, scenarios, selectedId, startMonth],
  );

  function update(id: ProjectionField['id'], value: number) {
    setAssumptions((a) => sanitizeAssumptions({ ...a, [id]: value }, a));
    setMessage(null);
  }

  function load(id: string) {
    setMessage(null);
    setConfirmDelete(false);
    if (id === UNSAVED) {
      setSelectedId(null);
      setName('');
      return;
    }
    const scenario = scenarios.find((s) => s.id === id);
    if (!scenario) return;
    setSelectedId(scenario.id);
    setName(scenario.name);
    setAssumptions(scenario.assumptions);
  }

  function fillFromMyNumbers() {
    // Listeners follow from streams and the current "streams per listener".
    const values = { ...baseline.values };
    if (baseline.monthlyStreams !== null && assumptions.streamsPerFan > 0) {
      values.startingFans = Math.round(baseline.monthlyStreams / assumptions.streamsPerFan);
    }
    const filled = PROJECTION_FIELDS.filter((f) => values[f.id] !== undefined);
    if (filled.length === 0) {
      setMessage({ tone: 'info', text: PROJECTION_COPY.noBaseline });
      return;
    }
    setAssumptions((a) => sanitizeAssumptions({ ...a, ...values }, a));
    setMessage({
      tone: 'success',
      text: PROJECTION_COPY.usedMyNumbers(filled.map((f) => f.label.toLowerCase()).join(', '), baseline.months),
    });
  }

  function save(asNew: boolean) {
    setMessage(null);
    startTransition(async () => {
      const saved = await saveProjectionAction(bandId, { id: asNew ? null : selectedId, name, assumptions });
      if (saved.ok) {
        setSelectedId(saved.id);
        setMessage({ tone: 'success', text: PROJECTION_COPY.saved });
      } else {
        setMessage({ tone: 'danger', text: saved.error });
      }
    });
  }

  function remove() {
    if (!selectedId) return;
    startTransition(async () => {
      const removed = await deleteProjectionAction(bandId, selectedId);
      if (!removed.ok) return setMessage({ tone: 'danger', text: removed.error });
      setCompareSlots((slots) => slots.map((s) => (s === selectedId ? null : s)));
      setSelectedId(null);
      setName('');
      setConfirmDelete(false);
    });
  }

  function toggleCompare(id: string) {
    setCompareSlots((slots) => {
      if (slots.includes(id)) return slots.map((s) => (s === id ? null : s));
      const next = [...slots];
      const free = next.indexOf(null);
      if (free >= 0) next[free] = id;
      else if (next.length < PROJECTION_LIMITS.compareMax) next.push(id);
      return next;
    });
  }

  // Running-total lines: this scenario plus compared ones (each keeps its slot color).
  const lineSeries: Series[] = [
    { key: CURRENT_KEY, label: name.trim() || PROJECTION_COPY.current, slot: FINANCE_CHART_SLOTS.currentScenario },
    ...compared.map((c) => ({ key: c.scenario.id, label: c.scenario.name, slot: c.slot })),
  ];
  const horizon = Math.max(result.months.length, ...compared.map((c) => c.result.months.length));
  const lineData: MonthRow[] = Array.from({ length: horizon }, (_, i) => {
    const row: MonthRow = { month: result.months[i]?.month ?? compared.find((c) => c.result.months[i])!.result.months[i]!.month };
    if (result.months[i]) row[CURRENT_KEY] = result.months[i]!.cumulative;
    for (const c of compared) if (c.result.months[i]) row[c.scenario.id] = c.result.months[i]!.cumulative;
    return row;
  });

  const mixSeries: Series[] = [
    { key: 'streaming', label: PROJECTION_COPY.mixSeries.streaming, slot: FINANCE_CHART_SLOTS.mix.streaming },
    { key: 'tickets', label: PROJECTION_COPY.mixSeries.tickets, slot: FINANCE_CHART_SLOTS.mix.tickets },
    { key: 'merch', label: PROJECTION_COPY.mixSeries.merch, slot: FINANCE_CHART_SLOTS.mix.merch },
  ];
  const mixData: MonthRow[] = result.months.map((m) => ({
    month: m.month,
    streaming: m.streamingRevenue,
    tickets: m.ticketRevenue,
    merch: m.merchRevenue,
  }));

  const tableMonths = [...new Set([...PROJECTION_TABLE_MONTHS.filter((n) => n <= result.months.length), result.months.length])];

  const askHref = useMemo(() => {
    const assumptionLines = PROJECTION_FIELDS.map((f) =>
      PROJECTION_COPY.line(f.label, formatField(f, assumptions[f.id], currency)),
    ).join('\n');
    const resultLines = [
      PROJECTION_COPY.line(PROJECTION_COPY.breakEven, breakEvenText(result)),
      PROJECTION_COPY.line(PROJECTION_COPY.netTotal(assumptions.months), formatMoney(result.totalNet, currency)),
      PROJECTION_COPY.line(PROJECTION_COPY.endMonthly, formatMoney(result.endMonthlyNet, currency)),
      PROJECTION_COPY.line(PROJECTION_COPY.endFans, formatNumber(result.endFans)),
    ].join('\n');
    const prompt = PROJECTION_COPY.askPrompt(name.trim() || PROJECTION_COPY.current, assumptionLines, resultLines);
    return `${MANAGER_HREF}?${new URLSearchParams({ [MANAGER_PROMPT_PARAM]: prompt }).toString()}`;
  }, [assumptions, result, name, currency]);

  const otherScenarios = scenarios.filter((s) => s.id !== selectedId);

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-sm text-fg-muted">{PROJECTION_COPY.intro}</p>

      {/* Scenario bar */}
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label={PROJECTION_COPY.scenarioLabel}
            options={[
              { value: UNSAVED, label: PROJECTION_COPY.unsaved },
              ...scenarios.map((s) => ({ value: s.id, label: s.name })),
            ]}
            value={selectedId ?? UNSAVED}
            onChange={(e) => load(e.target.value)}
            className="w-60"
          />
          {!readOnly && (
            <>
              <TextField
                label={PROJECTION_COPY.nameLabel}
                placeholder={PROJECTION_COPY.namePlaceholder}
                value={name}
                maxLength={PROJECTION_LIMITS.nameMaxLength}
                onChange={(e) => setName(e.target.value)}
                className="w-60"
              />
              <Button onClick={() => save(false)} disabled={pending || !name.trim()} className="mb-px">
                {pending ? <ThreeDotLoader className="text-on-purple" label={PROJECTION_COPY.save} /> : PROJECTION_COPY.save}
              </Button>
              {selectedId && (
                <Button variant="secondary" onClick={() => save(true)} disabled={pending || !name.trim()} className="mb-px">
                  {PROJECTION_COPY.saveAsNew}
                </Button>
              )}
              {selectedId &&
                (confirmDelete ? (
                  <Button variant="danger" onClick={remove} onBlur={() => setConfirmDelete(false)} disabled={pending} autoFocus className="mb-px">
                    {PROJECTION_COPY.confirmRemove}
                  </Button>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirmDelete(true)} disabled={pending} className="mb-px">
                    {PROJECTION_COPY.remove}
                  </Button>
                ))}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={fillFromMyNumbers}>
            <Sparkles size={ICON_SIZE.button} />
            {PROJECTION_COPY.useMyNumbers}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setAssumptions(defaultAssumptions());
              setMessage(null);
            }}
          >
            <RotateCcw size={ICON_SIZE.button} />
            {PROJECTION_COPY.reset}
          </Button>
          <Link href={askHref} className={buttonClasses('ghost', 'sm')}>
            <Bot size={ICON_SIZE.button} />
            {PROJECTION_COPY.ask}
          </Link>
        </div>
        {readOnly && <p className="text-xs text-fg-subtle">{PROJECTION_COPY.readOnly}</p>}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        {/* Assumptions */}
        <div className="flex flex-col gap-6">
          {PROJECTION_GROUPS.map((group) => (
            <Card key={group.id} className="flex flex-col gap-5">
              <h2 className="text-base font-semibold italic tracking-tight">{group.label}</h2>
              {group.fields.map((field) => (
                <AssumptionInput
                  key={field.id}
                  field={field}
                  value={assumptions[field.id]}
                  currency={currency}
                  onChange={(v) => update(field.id, v)}
                />
              ))}
            </Card>
          ))}
        </div>

        {/* Results */}
        <div className="flex min-w-0 flex-col gap-6">
          <dl className="grid grid-cols-2 gap-3">
            <StatTile label={PROJECTION_COPY.breakEven} value={breakEvenText(result)} />
            <StatTile label={PROJECTION_COPY.netTotal(assumptions.months)} value={formatMoney(result.totalNet, currency)} />
            <StatTile label={PROJECTION_COPY.endMonthly} value={formatMoney(result.endMonthlyNet, currency)} />
            <StatTile label={PROJECTION_COPY.endFans} value={formatNumber(result.endFans)} />
          </dl>

          <ChartCard title={PROJECTION_COPY.cumulativeHeading}>
            {otherScenarios.length > 0 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">
                  {PROJECTION_COPY.compareLabel}{' '}
                  <span className="font-normal text-fg-subtle">{PROJECTION_COPY.compareHint(PROJECTION_LIMITS.compareMax)}</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {otherScenarios.map((s) => {
                    const slotIndex = compareSlots.indexOf(s.id);
                    const on = slotIndex >= 0;
                    const full = !on && compareSlots.filter(Boolean).length >= PROJECTION_LIMITS.compareMax;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={on}
                        disabled={full}
                        onClick={() => toggleCompare(s.id)}
                        className={
                          'inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm transition-colors ' +
                          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple disabled:cursor-not-allowed disabled:opacity-50 ' +
                          (on ? 'border-purple/60 bg-purple-soft' : 'border-line text-fg-muted hover:bg-surface-hover')
                        }
                      >
                        {on && <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: seriesColor(slotIndex + 1) }} />}
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <Legend series={lineSeries} />
            <MonthlyLines data={lineData} series={lineSeries} format={money} zeroLine />
            <ChartTable data={lineData} series={lineSeries} format={money} />
          </ChartCard>

          <ChartCard title={PROJECTION_COPY.mixHeading}>
            <Legend series={mixSeries} />
            <StackedMonthlyBars data={mixData} series={mixSeries} format={money} />
            <ChartTable data={mixData} series={mixSeries} format={money} />
          </ChartCard>

          <ChartCard title={PROJECTION_COPY.tableHeading}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-fg-subtle">
                  <tr className="border-b border-line">
                    <th scope="col" className="py-2 pr-4 font-medium">{PROJECTION_COPY.tableColumns.month}</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">{PROJECTION_COPY.tableColumns.fans}</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">{PROJECTION_COPY.tableColumns.revenue}</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">{PROJECTION_COPY.tableColumns.costs}</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">{PROJECTION_COPY.tableColumns.net}</th>
                    <th scope="col" className="py-2 text-right font-medium">{PROJECTION_COPY.tableColumns.cumulative}</th>
                  </tr>
                </thead>
                <tbody>
                  {tableMonths.map((n) => {
                    const m = result.months[n - 1]!;
                    return (
                      <tr key={n} className="border-b border-line/60">
                        <th scope="row" className="py-1.5 pr-4 font-normal text-fg-muted">
                          {PROJECTION_COPY.monthN(n, formatMonth(m.month))}
                        </th>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{formatNumber(m.fans)}</td>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{formatMoney(m.revenue, currency)}</td>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{formatMoney(m.costs, currency)}</td>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{formatMoney(m.net, currency)}</td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{formatMoney(m.cumulative, currency)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ChartCard>

          <p className="text-xs text-fg-subtle">{PROJECTION_COPY.disclaimer}</p>
        </div>
      </div>
    </div>
  );
}

/** A slider with a number box beside it. */
function AssumptionInput({
  field,
  value,
  currency,
  onChange,
}: {
  field: ProjectionField;
  value: number;
  currency: string;
  onChange: (value: number) => void;
}) {
  const inputId = `projection-${field.id}`;
  const hintId = field.hint ? `${inputId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="text-sm font-medium">
          {field.label}
        </label>
        <span className="flex items-center gap-1.5 text-xs text-fg-subtle">
          {field.format === 'money' && currency}
          <input
            id={inputId}
            type="number"
            inputMode="decimal"
            min={field.min}
            max={field.max}
            step={field.step}
            value={value}
            aria-describedby={hintId}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (e.target.value !== '' && Number.isFinite(n)) onChange(n);
            }}
            className="h-8 w-24 rounded-control border border-line bg-surface px-2 text-right text-sm text-fg tabular-nums focus-visible:outline-2 focus-visible:outline-purple"
          />
          {field.format === 'percent' && PROJECTION_COPY.percentSign}
        </span>
      </div>
      <input
        type="range"
        min={field.min}
        max={field.max}
        step={field.step}
        value={value}
        aria-label={field.label}
        aria-valuetext={formatField(field, value, currency)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer accent-(--bms-purple)"
      />
      {field.hint && (
        <p id={hintId} className="text-xs text-fg-subtle">
          {field.hint}
        </p>
      )}
    </div>
  );
}
