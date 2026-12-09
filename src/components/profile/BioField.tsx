'use client';

import { Sparkles, Undo2, WandSparkles } from 'lucide-react';
import { useState, useTransition } from 'react';
import { BIO_AI_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextArea } from '@/components/ui/TextArea';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { generateBioAction } from '@/server/ai/actions';
import type { BioLength, BioMode } from '@/server/ai/bio';

/** A bio textarea with "Write with AI" / "Tighten with AI" buttons and a one-step undo. */
export function BioField({
  bandId,
  length,
  name,
  label,
  hint,
  rows,
  maxLength,
  value,
  onChange,
  error,
  readOnly,
}: {
  bandId: string;
  length: BioLength;
  name: string;
  label: string;
  hint: string;
  rows: number;
  maxLength: number;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  readOnly: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [aiError, setAiError] = useState<string | null>(null);
  const [previous, setPrevious] = useState<string | null>(null);

  function run(mode: BioMode) {
    setAiError(null);
    startTransition(async () => {
      const result = await generateBioAction(bandId, length, mode, value);
      if (result.ok) {
        setPrevious(value);
        onChange(result.text);
      } else {
        setAiError(result.error);
      }
    });
  }

  function undo() {
    if (previous === null) return;
    onChange(previous);
    setPrevious(null);
  }

  const footer = readOnly ? undefined : (
    <>
      {previous !== null && !pending && (
        <Button variant="ghost" size="sm" onClick={undo}>
          <Undo2 size={ICON_SIZE.button} />
          {BIO_AI_COPY.undo}
        </Button>
      )}
      {pending ? (
        <span className="inline-flex h-8 items-center gap-2 px-2 text-sm text-fg-muted">
          <ThreeDotLoader label={BIO_AI_COPY.working} />
          {BIO_AI_COPY.working}
        </span>
      ) : (
        <>
          <Button variant="secondary" size="sm" onClick={() => run('tighten')} disabled={!value.trim()}>
            <WandSparkles size={ICON_SIZE.button} />
            {BIO_AI_COPY.tighten}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => run('write')}>
            <Sparkles size={ICON_SIZE.button} className="text-purple" />
            {BIO_AI_COPY.write}
          </Button>
        </>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-2">
      <TextArea
        name={name}
        label={label}
        hint={hint}
        rows={rows}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        error={error}
        readOnly={readOnly || pending}
        aria-busy={pending || undefined}
        footer={footer}
      />
      {aiError && <Notice tone="danger">{aiError}</Notice>}
    </div>
  );
}
