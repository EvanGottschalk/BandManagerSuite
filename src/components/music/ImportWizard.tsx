'use client';

import { CheckCircle2, Download, FileUp } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { IMPORT_COPY, STATS_COPY } from '@config/copy';
import {
  FALLBACK_STAT_PLATFORM,
  IMPORT_ACCEPT,
  IMPORT_FIELDS,
  IMPORT_LIMITS,
  IMPORT_PRESETS,
  IMPORT_TEMPLATE,
  MUSIC_TABS,
  STAT_PLATFORMS,
  type ImportFieldId,
  type StatPlatformId,
} from '@config/music';
import { BASE_CURRENCY, FINANCE_TABS } from '@config/finance';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { formatBytes, formatMoney, formatNumber } from '@/lib/format';
import { keepColumns, parseCsv, toCsv, type CsvTable } from '@/lib/music/csv';
import { detectMapping, getPreset, type ColumnMapping } from '@/lib/music/importer';
import { importStatsAction, type ImportSummary, type ImportTargets } from '@/server/music/import';
import type { TrackOption } from '@/server/music/queries';

const STATS_HREF = MUSIC_TABS.find((t) => t.id === 'stats')!.href;
const LEDGER_HREF = FINANCE_TABS.find((t) => t.id === 'ledger')!.href;
const NOT_MAPPED = '';

type LoadedFile = { name: string; table: CsvTable };

function downloadTemplate() {
  const csv = toCsv([IMPORT_TEMPLATE.header, ...IMPORT_TEMPLATE.exampleRows]);
  const url = URL.createObjectURL(new Blob([csv], { type: IMPORT_TEMPLATE.contentType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = IMPORT_TEMPLATE.fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Pick a source and file, check the column mapping, preview the result, then import.
 * Used on Music → Import (song numbers first) and Costs & Revenue → Import (earnings first):
 * `defaultTargets` sets where the file goes, `presetIds` limits the sources offered.
 */
export function ImportWizard({
  bandId,
  tracks,
  defaultTargets = { stats: true, ledger: false },
  presetIds,
  heading = IMPORT_COPY.heading,
  description = IMPORT_COPY.description,
}: {
  bandId: string;
  tracks: TrackOption[];
  defaultTargets?: ImportTargets;
  presetIds?: readonly string[];
  heading?: string;
  description?: string;
}) {
  const presets = presetIds ? IMPORT_PRESETS.filter((p) => presetIds.includes(p.id)) : IMPORT_PRESETS;
  const [presetId, setPresetId] = useState<string>(presets[0]!.id);
  const [targets, setTargets] = useState<ImportTargets>(defaultTargets);
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [platform, setPlatform] = useState<StatPlatformId>(FALLBACK_STAT_PLATFORM);
  const [month, setMonth] = useState('');
  const [trackId, setTrackId] = useState('');
  const [createMissing, setCreateMissing] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const preset = getPreset(presetId)!;

  // Any change to the choices invalidates an earlier check.
  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setSummary(null);
      setError(null);
    };
  }

  function applyPreset(id: string, loaded: LoadedFile | null) {
    const next = getPreset(id)!;
    setPresetId(id);
    setMapping(loaded ? detectMapping(loaded.table.headers, next) : {});
    setPlatform(next.defaultPlatform ?? FALLBACK_STAT_PLATFORM);
    setSummary(null);
    setError(null);
  }

  async function onFile(picked: File | undefined) {
    setSummary(null);
    setError(null);
    if (!picked) return;
    if (picked.size > IMPORT_LIMITS.maxFileBytes) {
      setError(IMPORT_COPY.tooLarge(formatBytes(IMPORT_LIMITS.maxFileBytes)));
      return;
    }
    let table: ReturnType<typeof parseCsv>;
    try {
      table = parseCsv(await picked.text(), IMPORT_LIMITS.maxRows);
    } catch {
      setError(IMPORT_COPY.readError);
      return;
    }
    if (table.truncated) return setError(IMPORT_COPY.tooManyRows(formatNumber(IMPORT_LIMITS.maxRows)));
    if (table.headers.length === 0 || table.rows.length === 0) return setError(IMPORT_COPY.noRows);
    const loaded = { name: picked.name, table };
    setFile(loaded);
    applyPreset(presetId, loaded);
  }

  const mapped = (field: ImportFieldId) => Boolean(mapping[field]);
  const needsPlatform = !mapped('platform');
  const needsMonth = !mapped('date');
  const needsTrack = !mapped('title') && !mapped('isrc');
  const usedHeaders = IMPORT_FIELDS.flatMap((f) => (mapping[f.id] ? [mapping[f.id]!] : []));
  // Earnings can only go to the ledger when the file has an earnings column.
  const effectiveTargets: ImportTargets = { stats: targets.stats, ledger: targets.ledger && mapped('revenue') };
  const hasTarget = effectiveTargets.stats || effectiveTargets.ledger;
  const ready = file && hasTarget && (!needsMonth || month) && (!needsTrack || trackId);

  function run(commit: boolean) {
    if (!file) return;
    setError(null);
    startTransition(async () => {
      const result = await importStatsAction({
        bandId,
        fileName: file.name,
        text: keepColumns(file.table, usedHeaders),
        presetId,
        mapping,
        platform: needsPlatform ? platform : undefined,
        month: needsMonth ? month : undefined,
        trackId: needsTrack ? trackId : undefined,
        createMissing: effectiveTargets.stats && createMissing,
        targets: effectiveTargets,
        commit,
      });
      if (result.ok) setSummary(result.summary);
      else setError(result.error);
    });
  }

  function startOver() {
    setFile(null);
    setMapping({});
    setMonth('');
    setTrackId('');
    setSummary(null);
    setError(null);
  }

  if (summary?.committed) {
    return (
      <Card className="flex flex-col items-start gap-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold italic tracking-tight">
          <CheckCircle2 size={ICON_SIZE.nav} className="text-green" />
          {IMPORT_COPY.doneHeading}
        </h2>
        <p className="text-sm text-fg-muted">{IMPORT_COPY.done(summary.statRows, summary.ledgerEntries)}</p>
        <SummaryList summary={summary} />
        <div className="flex flex-wrap gap-3">
          {summary.statRows > 0 && (
            <Link href={STATS_HREF} className={buttonClasses()}>
              {IMPORT_COPY.viewStats}
            </Link>
          )}
          {summary.ledgerEntries > 0 && (
            <Link href={LEDGER_HREF} className={buttonClasses(summary.statRows > 0 ? 'secondary' : 'primary')}>
              {IMPORT_COPY.viewLedger}
            </Link>
          )}
          <Button variant="secondary" onClick={startOver}>
            {IMPORT_COPY.startOver}
          </Button>
        </div>
      </Card>
    );
  }

  const headerOptions = [
    { value: NOT_MAPPED, label: IMPORT_COPY.notInFile },
    ...(file?.table.headers ?? []).filter(Boolean).map((h) => ({ value: h, label: h })),
  ];
  const previewHeaders = usedHeaders.length ? usedHeaders : (file?.table.headers ?? []);
  const previewIndexes = previewHeaders.map((h) => file?.table.headers.indexOf(h) ?? -1);

  return (
    <Card className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold italic tracking-tight">{heading}</h2>
        <p className="max-w-3xl text-sm text-fg-muted">{description}</p>
      </div>

      {/* 1. Source */}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-medium">{IMPORT_COPY.sourceLabel}</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {presets.map((p) => (
            <label
              key={p.id}
              className={cn(
                'flex cursor-pointer flex-col gap-1 rounded-control border-brand p-3 text-sm transition-colors',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-purple',
                p.id === presetId ? 'border-purple/60 bg-purple-soft' : 'border-line hover:bg-surface-hover',
              )}
            >
              <input
                type="radio"
                name="preset"
                value={p.id}
                checked={p.id === presetId}
                onChange={() => applyPreset(p.id, file)}
                className="sr-only"
              />
              <span className="font-semibold">{p.label}</span>
              <span className="text-xs text-fg-muted">{p.description}</span>
            </label>
          ))}
        </div>
        {preset.id === 'generic' && (
          <Button variant="ghost" size="sm" className="self-start" onClick={downloadTemplate}>
            <Download size={ICON_SIZE.button} />
            {IMPORT_COPY.templateLink}
          </Button>
        )}
      </fieldset>

      {/* 2. File */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInput}
          type="file"
          accept={IMPORT_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={IMPORT_COPY.fileLabel}
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <Button variant={file ? 'secondary' : 'primary'} onClick={() => fileInput.current?.click()} disabled={pending}>
          <FileUp size={ICON_SIZE.button} />
          {file ? IMPORT_COPY.changeFile : IMPORT_COPY.chooseFile}
        </Button>
        {file && (
          <span className="text-sm text-fg-muted">
            {file.name}
            {' · '}
            {IMPORT_COPY.historyRows(file.table.rows.length)}
          </span>
        )}
      </div>

      {error && <Notice tone="danger">{error}</Notice>}

      {file && (
        <>
          {/* 3. Columns */}
          <section className="flex flex-col gap-3">
            <div>
              <h3 className="font-semibold">{IMPORT_COPY.mappingHeading}</h3>
              <p className="text-sm text-fg-muted">{IMPORT_COPY.mappingBody}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {IMPORT_FIELDS.map((field) => (
                <SelectField
                  key={field.id}
                  label={field.label}
                  options={headerOptions}
                  value={mapping[field.id] ?? NOT_MAPPED}
                  onChange={(e) => changed(setMapping)({ ...mapping, [field.id]: e.target.value || undefined })}
                />
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {needsPlatform && (
                <SelectField
                  label={IMPORT_COPY.platformLabel}
                  options={STAT_PLATFORMS.map((p) => ({ value: p.id, label: p.label }))}
                  value={platform}
                  onChange={(e) => changed(setPlatform)(e.target.value as StatPlatformId)}
                />
              )}
              {needsMonth && (
                <TextField
                  type="month"
                  label={IMPORT_COPY.monthLabel}
                  hint={IMPORT_COPY.monthHint}
                  value={month}
                  onChange={(e) => changed(setMonth)(e.target.value)}
                />
              )}
              {needsTrack && (
                <SelectField
                  label={IMPORT_COPY.trackLabel}
                  hint={IMPORT_COPY.trackHint}
                  options={[
                    { value: '', label: IMPORT_COPY.chooseTrack },
                    ...tracks.map((t) => ({ value: t.id, label: STATS_COPY.trackOption(t.title, t.releaseTitle) })),
                  ]}
                  value={trackId}
                  onChange={(e) => changed(setTrackId)(e.target.value)}
                />
              )}
            </div>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium">{IMPORT_COPY.targetsLabel}</legend>
              <Checkbox
                checked={targets.stats}
                onChange={(checked) => changed(setTargets)({ ...targets, stats: checked })}
                label={IMPORT_COPY.targetStats}
                hint={IMPORT_COPY.targetStatsHint}
              />
              <Checkbox
                checked={effectiveTargets.ledger}
                disabled={!mapped('revenue')}
                onChange={(checked) => changed(setTargets)({ ...targets, ledger: checked })}
                label={IMPORT_COPY.targetLedger}
                hint={mapped('revenue') ? IMPORT_COPY.targetLedgerHint : IMPORT_COPY.targetLedgerNeedsRevenue}
              />
              {!hasTarget && <p className="text-xs text-danger">{IMPORT_COPY.noTarget}</p>}
            </fieldset>

            {!needsTrack && targets.stats && (
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={createMissing}
                  onChange={(e) => changed(setCreateMissing)(e.target.checked)}
                  className="mt-0.5 size-4 accent-(--bms-purple)"
                />
                <span>
                  <span className="font-medium">{IMPORT_COPY.createMissing}</span>
                  <span className="block text-xs text-fg-muted">{IMPORT_COPY.createMissingHint}</span>
                </span>
              </label>
            )}
          </section>

          {/* Preview */}
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">{IMPORT_COPY.previewHeading}</h3>
            <div className="overflow-x-auto rounded-control border border-line">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-raised text-fg-subtle">
                  <tr>
                    {previewHeaders.map((h) => (
                      <th key={h} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {file.table.rows.slice(0, IMPORT_LIMITS.previewRows).map((row, r) => (
                    <tr key={r} className="border-t border-line">
                      {previewIndexes.map((i, c) => (
                        <td key={c} className="px-3 py-1.5 whitespace-nowrap text-fg-muted">
                          {i >= 0 ? row[i] : ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {summary && (
            <section className="flex flex-col gap-3 rounded-control border border-line p-4">
              <h3 className="font-semibold">{IMPORT_COPY.resultHeading}</h3>
              <SummaryList summary={summary} />
              {summary.statRows === 0 && summary.ledgerEntries === 0 && (
                <Notice tone="info">{IMPORT_COPY.nothingToImport}</Notice>
              )}
            </section>
          )}

          <div className="flex flex-wrap gap-3">
            {summary && summary.statRows + summary.ledgerEntries > 0 ? (
              <Button onClick={() => run(true)} disabled={pending}>
                {pending ? <ThreeDotLoader className="text-on-purple" label={IMPORT_COPY.importing} /> : IMPORT_COPY.import}
              </Button>
            ) : (
              <Button onClick={() => run(false)} disabled={pending || !ready}>
                {pending ? <ThreeDotLoader className="text-on-purple" label={IMPORT_COPY.checking} /> : IMPORT_COPY.check}
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function Checkbox({
  checked,
  disabled,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <label className={cn('flex items-start gap-3 text-sm', disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer')}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-(--bms-purple)"
      />
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-xs text-fg-muted">{hint}</span>
      </span>
    </label>
  );
}

function SummaryList({ summary }: { summary: ImportSummary }) {
  const skipped = Object.entries(summary.skipped).filter(([, n]) => n);
  const skippedTotal = skipped.reduce((s, [, n]) => s + (n ?? 0), 0);
  const rows: [string, string][] = [[IMPORT_COPY.summary.rowsRead, formatNumber(summary.rowsRead)]];
  if (summary.statRows) rows.push([IMPORT_COPY.summary.statRows, formatNumber(summary.statRows)]);
  rows.push([IMPORT_COPY.summary.matched, formatNumber(summary.matchedSongs)]);
  if (summary.createdSongs) rows.push([IMPORT_COPY.summary.created, formatNumber(summary.createdSongs)]);
  if (summary.unmatchedCount) rows.push([IMPORT_COPY.summary.unmatched, formatNumber(summary.unmatchedCount)]);
  if (skippedTotal) rows.push([IMPORT_COPY.summary.skipped, formatNumber(skippedTotal)]);
  if (summary.ledgerEntries) {
    rows.push([IMPORT_COPY.summary.ledgerEntries, formatNumber(summary.ledgerEntries)]);
    rows.push([IMPORT_COPY.summary.ledgerTotal, formatMoney(summary.ledgerTotal, BASE_CURRENCY)]);
  }
  if (summary.ledgerNoRate) rows.push([IMPORT_COPY.summary.ledgerNoRate, formatNumber(summary.ledgerNoRate)]);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {skipped.length > 0 && (
        <p className="text-xs text-fg-subtle">
          {skipped
            .map(([reason, n]) => `${formatNumber(n ?? 0)} ${IMPORT_COPY.skipReasons[reason as keyof typeof IMPORT_COPY.skipReasons]}`)
            .join(', ')}
        </p>
      )}
      {summary.unmatched.length > 0 && (
        <div>
          <p className="text-xs font-medium text-fg-muted">{IMPORT_COPY.unmatchedHeading}</p>
          <p className="text-xs text-fg-subtle">
            {summary.unmatched.join(', ')}
            {summary.unmatchedCount > summary.unmatched.length &&
              ` ${IMPORT_COPY.unmatchedMore(summary.unmatchedCount - summary.unmatched.length)}`}
          </p>
        </div>
      )}
    </div>
  );
}
