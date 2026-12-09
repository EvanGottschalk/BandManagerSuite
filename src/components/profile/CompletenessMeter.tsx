import { Check } from 'lucide-react';
import { COMPLETENESS_THRESHOLDS } from '@config/band_profile';
import { COMPLETENESS_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import type { CompletenessResult } from '@/lib/profile/completeness';

function meterTone(percent: number) {
  if (percent < COMPLETENESS_THRESHOLDS.low) return { bar: 'bg-danger', text: 'text-danger' };
  if (percent < COMPLETENESS_THRESHOLDS.good) return { bar: 'bg-purple', text: 'text-purple' };
  return { bar: 'bg-green', text: 'text-green' };
}

/** Profile completeness: a percentage bar plus the checks that are still missing. */
export function CompletenessMeter({ result }: { result: CompletenessResult }) {
  const tone = meterTone(result.percent);
  const missing = result.checks.filter((c) => !c.done);

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{COMPLETENESS_COPY.title}</h2>
        <span className={cn('text-2xl font-semibold tabular-nums italic', tone.text)}>
          {result.percent}
          {'%'}
        </span>
      </div>
      <div
        role="meter"
        aria-label={COMPLETENESS_COPY.meterLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={result.percent}
        className="mt-3 h-2 overflow-hidden rounded-full bg-surface-raised"
      >
        <div className={cn('h-full rounded-full transition-[width]', tone.bar)} style={{ width: `${result.percent}%` }} />
      </div>
      <p className="mt-3 text-sm text-fg-muted">{COMPLETENESS_COPY.body}</p>

      {missing.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm font-medium text-green">
          <Check size={ICON_SIZE.button} />
          {COMPLETENESS_COPY.complete}
        </p>
      ) : (
        <>
          <h3 className="mt-5 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
            {COMPLETENESS_COPY.missingHeading}
          </h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {missing.map((check) => (
              <li key={check.id} className="rounded-full border-brand border-line px-2.5 py-1 text-xs text-fg-muted">
                {check.label}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
