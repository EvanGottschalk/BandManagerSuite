'use client';

import { useState, useTransition } from 'react';
import { IMPORT_COPY } from '@config/copy';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { undoImportAction } from '@/server/music/import';

export type ImportHistoryItem = {
  id: string;
  source: string;
  fileName: string;
  rows: number;
  entries: number; // Revenue entries added to Costs & Revenue
  when: string;
  by: string | null;
};

/** Past imports, newest first, each with Undo. */
export function ImportHistory({
  bandId,
  imports,
  readOnly,
}: {
  bandId: string;
  imports: ImportHistoryItem[];
  readOnly: boolean;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function undo(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await undoImportAction(bandId, id);
      if (!result.ok) setError(result.error);
      setConfirming(null);
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold italic tracking-tight">{IMPORT_COPY.historyHeading}</h2>
        {!readOnly && imports.length > 0 && <p className="text-sm text-fg-muted">{IMPORT_COPY.undoHint}</p>}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {imports.length === 0 ? (
        <p className="text-sm text-fg-muted">{IMPORT_COPY.historyEmpty}</p>
      ) : (
        <ul className="divide-y divide-line" aria-busy={pending || undefined}>
          {imports.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate font-medium">{item.fileName}</p>
                <p className="text-xs text-fg-subtle">
                  {[
                    item.source,
                    item.rows > 0 || item.entries === 0 ? IMPORT_COPY.historyRows(item.rows) : null,
                    item.entries > 0 ? IMPORT_COPY.historyEntries(item.entries) : null,
                    item.when,
                    item.by,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {!readOnly &&
                (confirming === item.id ? (
                  <Button variant="danger" size="sm" onClick={() => undo(item.id)} onBlur={() => setConfirming(null)} disabled={pending} autoFocus>
                    {IMPORT_COPY.confirmUndo}
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => setConfirming(item.id)} disabled={pending}>
                    {IMPORT_COPY.undo}
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
