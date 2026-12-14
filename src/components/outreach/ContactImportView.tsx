'use client';

import { ArrowLeft, CheckCircle2, Download, FileUp } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { CONTACT_TYPES } from '@config/contacts';
import { CONTACT_IMPORT_COPY as COPY } from '@config/copy';
import { CONTACT_IMPORT_FIELDS, CONTACT_IMPORT_FILE, CONTACT_IMPORT_LIMITS, DIRECT_CONTACTS_ROUTE } from '@config/outreach';
import { ICON_SIZE } from '@config/ui_config';
import type { ContactType } from '@/generated/prisma/enums';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { formatBytes } from '@/lib/format';
import { parseCsv, toCsv } from '@/lib/music/csv';
import { detectContactMapping, type ContactMapping } from '@/lib/outreach/contactImport';
import { importContactsAction, type ContactImportPreview } from '@/server/outreach/actions';

const NOT_MAPPED = '';
const typeLabel = (id: string) => CONTACT_TYPES.find((t) => t.id === id)?.label ?? id;

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([toCsv(COPY.templateRows)], { type: CONTACT_IMPORT_FILE.contentType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = COPY.templateFile;
  link.click();
  URL.revokeObjectURL(url);
}

type Loaded = { name: string; size: number; text: string; headers: string[]; truncated: boolean };

/** Contacts → Import: pick a CSV, match columns, check the preview, import. */
export function ContactImportView({ bandId }: { bandId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Loaded | null>(null);
  const [mapping, setMapping] = useState<ContactMapping>({});
  const [defaultType, setDefaultType] = useState<ContactType>(CONTACT_TYPES[0]!.id);
  const [preview, setPreview] = useState<ContactImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'read' | 'check' | 'import' | null>(null);
  const [, startTransition] = useTransition();

  function reset() {
    setFile(null);
    setMapping({});
    setPreview(null);
    setError(null);
    if (input.current) input.current.value = '';
  }

  async function onFile(f: File | undefined) {
    reset();
    if (!f) return;
    if (f.size > CONTACT_IMPORT_LIMITS.maxFileBytes) return setError(COPY.fileTooBig);
    setBusy('read');
    try {
      const text = await f.text();
      const table = parseCsv(text, CONTACT_IMPORT_LIMITS.maxRows);
      if (table.headers.length === 0) return setError(COPY.unreadable);
      if (table.rows.length === 0) return setError(COPY.noRows);
      setFile({ name: f.name, size: f.size, text, headers: table.headers, truncated: table.truncated });
      setMapping(detectContactMapping(table.headers));
    } catch {
      setError(COPY.unreadable);
    } finally {
      setBusy(null);
    }
  }

  function run(dryRun: boolean) {
    if (!file) return;
    setError(null);
    setBusy(dryRun ? 'check' : 'import');
    startTransition(async () => {
      try {
        const result = await importContactsAction(bandId, { csv: file.text, mapping, defaultType, dryRun });
        if (!result.ok) setError(result.error);
        else setPreview(result);
      } finally {
        setBusy(null);
      }
    });
  }

  const done = preview?.imported;

  return (
    <div className="flex flex-col gap-6">
      <Link href={DIRECT_CONTACTS_ROUTE} className="inline-flex items-center gap-1.5 self-start text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={ICON_SIZE.button} />
        {COPY.back}
      </Link>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold italic tracking-tight">{COPY.title}</h2>
            <p className="mt-1 max-w-2xl text-sm text-fg-muted">{COPY.intro}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={downloadTemplate} className="shrink-0">
            <Download size={ICON_SIZE.button} />
            {COPY.template}
          </Button>
        </div>

        {done ? (
          <div className="flex flex-col gap-4">
            <Notice tone="success" className="flex items-start gap-2">
              <CheckCircle2 size={ICON_SIZE.button} className="mt-0.5 shrink-0" />
              <span>
                {COPY.done(done.created)} {COPY.doneSkipped(done.duplicates, done.overLimit)}
              </span>
            </Notice>
            <div className="flex flex-wrap gap-2">
              <Link href={DIRECT_CONTACTS_ROUTE} className={buttonClasses('primary')}>
                {COPY.viewContacts}
              </Link>
              <Button variant="secondary" onClick={reset}>
                {COPY.another}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={input}
                type="file"
                accept={CONTACT_IMPORT_FILE.accept}
                className="sr-only"
                id="contact-import-file"
                onChange={(e) => onFile(e.target.files?.[0])}
              />
              <label htmlFor="contact-import-file" className={buttonClasses('secondary', 'md', 'cursor-pointer')}>
                <FileUp size={ICON_SIZE.button} />
                {COPY.choose}
              </label>
              {busy === 'read' && <ThreeDotLoader label={COPY.reading} />}
              {file && (
                <span className="text-sm text-fg-muted">{[file.name, formatBytes(file.size)].join(' · ')}</span>
              )}
            </div>
            {file?.truncated && <Notice tone="info">{COPY.truncated(CONTACT_IMPORT_LIMITS.maxRows)}</Notice>}

            {file && (
              <section className="flex flex-col gap-4 border-t border-line pt-4">
                <h3 className="font-semibold">{COPY.mappingHeading}</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {CONTACT_IMPORT_FIELDS.map((field) => (
                    <SelectField
                      key={field.id}
                      label={field.label}
                      options={[{ value: NOT_MAPPED, label: COPY.notMapped }, ...file.headers.map((h) => ({ value: h, label: h }))]}
                      value={mapping[field.id] ?? NOT_MAPPED}
                      onChange={(e) => {
                        setPreview(null);
                        setMapping((m) => ({ ...m, [field.id]: e.target.value || undefined }));
                      }}
                    />
                  ))}
                  <SelectField
                    label={COPY.defaultTypeLabel}
                    options={CONTACT_TYPES.map((t) => ({ value: t.id, label: t.label }))}
                    value={defaultType}
                    onChange={(e) => {
                      setPreview(null);
                      setDefaultType(e.target.value as ContactType);
                    }}
                  />
                </div>
                {!preview && (
                  <Button className="self-start" onClick={() => run(true)} disabled={busy !== null}>
                    {busy === 'check' ? <ThreeDotLoader className="text-on-purple" label={COPY.checking} /> : COPY.check}
                  </Button>
                )}
              </section>
            )}

            {preview && (
              <section className="flex flex-col gap-4 border-t border-line pt-4">
                <h3 className="font-semibold">{COPY.previewHeading}</h3>
                <p className="text-sm">{COPY.summary(preview.ready, preview.total)}</p>
                {Object.values(preview.skipped).some((n) => n > 0) && (
                  <div className="text-sm text-fg-muted">
                    <p className="font-medium text-fg">{COPY.skippedHeading}</p>
                    <ul className="mt-1 list-inside list-disc">
                      {(Object.keys(preview.skipped) as (keyof typeof preview.skipped)[])
                        .filter((k) => preview.skipped[k] > 0)
                        .map((k) => (
                          <li key={k}>{COPY.skipped[k](preview.skipped[k])}</li>
                        ))}
                    </ul>
                  </div>
                )}
                {preview.sample.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">{COPY.sampleHeading}</p>
                    <ul className="divide-y divide-line rounded-control border border-line">
                      {preview.sample.map((c, i) => (
                        <li key={i} className="px-3 py-2 text-sm">
                          <span className="font-medium">{c.name}</span>
                          <span className="text-fg-muted">
                            {` · ${[typeLabel(c.type), c.organization, c.email, c.location].filter(Boolean).join(' · ')}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Button className="self-start" onClick={() => run(false)} disabled={busy !== null || preview.ready === 0}>
                  {busy === 'import' ? <ThreeDotLoader className="text-on-purple" label={COPY.importing} /> : COPY.import(preview.ready)}
                </Button>
              </section>
            )}
          </>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
      </Card>
    </div>
  );
}
