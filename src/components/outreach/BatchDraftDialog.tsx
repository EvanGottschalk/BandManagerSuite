'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { BATCH_DRAFT_COPY, FORM_COPY } from '@config/copy';
import { OUTREACH_PITCH } from '@config/outreach';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { draftWithAiAction } from '@/server/outreach/actions';
import type { ThreadCard } from '@/server/outreach/queries';

/**
 * Writes a pitch for each picked person in "To pitch" who has an email and no draft yet. One
 * request at a time (each is a full AI call), with progress and a stop button. Nothing is sent.
 */
export function BatchDraftDialog({
  bandId,
  threads,
  onClose,
  onReview,
}: {
  bandId: string;
  threads: ThreadCard[];
  onClose: () => void;
  onReview: () => void;
}) {
  const router = useRouter();
  const inStage = threads.filter((t) => t.stage === 'to_pitch' && !t.draft);
  const noEmail = inStage.filter((t) => !t.email && !t.optedOut).length;
  const optedOut = inStage.filter((t) => t.optedOut).length;
  const ready = inStage.filter((t) => t.email && !t.optedOut);

  const [picked, setPicked] = useState<Set<string>>(() => new Set(ready.slice(0, OUTREACH_PITCH.batchMax).map((t) => t.id)));
  const [notes, setNotes] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ ok: number; failures: string[] } | null>(null);
  const stopped = useRef(false);
  const running = progress !== null && result === null;

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < OUTREACH_PITCH.batchMax) next.add(id);
      return next;
    });
  }

  async function start() {
    const queue = ready.filter((t) => picked.has(t.id));
    stopped.current = false;
    setResult(null);
    setProgress({ done: 0, total: queue.length });
    let ok = 0;
    const failures: string[] = [];
    for (const [i, t] of queue.entries()) {
      if (stopped.current) break;
      setProgress({ done: i, total: queue.length });
      const r = await draftWithAiAction(bandId, t.id, { kind: 'pitch', notes });
      if (r.ok) ok++;
      else failures.push(BATCH_DRAFT_COPY.failedFor(t.contactName, r.error));
    }
    setResult({ ok, failures });
    router.refresh();
  }

  return (
    <Modal
      open
      wide
      onOpenChange={(open) => !open && !running && onClose()}
      title={BATCH_DRAFT_COPY.title}
      description={BATCH_DRAFT_COPY.description}
    >
      {result ? (
        <div className="flex flex-col gap-4">
          <Notice tone={result.failures.length ? 'info' : 'success'}>{BATCH_DRAFT_COPY.done(result.ok, result.failures.length)}</Notice>
          {result.failures.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm text-fg-muted">
              {result.failures.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose}>
              {FORM_COPY.close}
            </Button>
            {result.ok > 0 && <Button onClick={onReview}>{BATCH_DRAFT_COPY.review}</Button>}
          </div>
        </div>
      ) : running ? (
        <div className="flex flex-col items-center gap-4 py-6">
          <ThreeDotLoader label={BATCH_DRAFT_COPY.progress(progress.done, progress.total)} />
          <p className="text-sm text-fg-muted">{BATCH_DRAFT_COPY.progress(progress.done, progress.total)}</p>
          <Button variant="secondary" onClick={() => (stopped.current = true)}>
            {BATCH_DRAFT_COPY.stop}
          </Button>
        </div>
      ) : ready.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-fg-muted">{BATCH_DRAFT_COPY.noOne}</p>
          <Skipped noEmail={noEmail} optedOut={optedOut} />
          <Button variant="ghost" className="self-end" onClick={onClose}>
            {FORM_COPY.close}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{BATCH_DRAFT_COPY.pickLabel}</p>
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => setPicked(new Set(ready.slice(0, OUTREACH_PITCH.batchMax).map((t) => t.id)))}>
                {BATCH_DRAFT_COPY.selectAll}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setPicked(new Set())}>
                {BATCH_DRAFT_COPY.selectNone}
              </Button>
            </div>
          </div>
          <ul className="max-h-[40dvh] divide-y divide-line overflow-y-auto rounded-control border border-line">
            {ready.map((t) => (
              <li key={t.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-surface-hover">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 cursor-pointer accent-purple"
                    checked={picked.has(t.id)}
                    onChange={() => toggle(t.id)}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {t.contactName}
                    {t.organization && <span className="text-fg-muted">{` · ${t.organization}`}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {ready.length > OUTREACH_PITCH.batchMax && <p className="text-xs text-fg-subtle">{BATCH_DRAFT_COPY.max(OUTREACH_PITCH.batchMax)}</p>}
          <Skipped noEmail={noEmail} optedOut={optedOut} />
          <TextField
            label={BATCH_DRAFT_COPY.notesLabel}
            labelAside={FORM_COPY.optional}
            placeholder={BATCH_DRAFT_COPY.notesPlaceholder}
            maxLength={OUTREACH_PITCH.notesMaxLength}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose}>
              {FORM_COPY.cancel}
            </Button>
            <Button onClick={start} disabled={picked.size === 0}>
              {BATCH_DRAFT_COPY.start(picked.size)}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Skipped({ noEmail, optedOut }: { noEmail: number; optedOut: number }) {
  if (!noEmail && !optedOut) return null;
  return (
    <p className="text-xs text-fg-subtle">
      {[noEmail ? BATCH_DRAFT_COPY.skippedNoEmail(noEmail) : null, optedOut ? BATCH_DRAFT_COPY.skippedOptedOut(optedOut) : null]
        .filter(Boolean)
        .join(' ')}
    </p>
  );
}
