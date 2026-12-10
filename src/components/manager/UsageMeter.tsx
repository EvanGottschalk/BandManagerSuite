import { AI_USAGE_COPY } from '@config/copy';
import { cn } from '@/lib/cn';

const PERCENT = 100;

/** This month's AI use against the band's budget. */
export function UsageMeter({ ratio, low, exhausted }: { ratio: number; low: boolean; exhausted: boolean }) {
  const percent = Math.min(PERCENT, Math.round(ratio * PERCENT));
  return (
    <div className="flex flex-col gap-1.5 px-2">
      <div className="flex items-baseline justify-between text-xs text-fg-subtle">
        <span>{AI_USAGE_COPY.label}</span>
        <span>{`${percent}%`}</span>
      </div>
      <div
        role="meter"
        aria-label={AI_USAGE_COPY.label}
        aria-valuemin={0}
        aria-valuemax={PERCENT}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-surface-raised"
      >
        <div
          className={cn('h-full rounded-full', exhausted ? 'bg-danger' : low ? 'bg-purple' : 'bg-green')}
          style={{ width: `${percent}%` }}
        />
      </div>
      {(low || exhausted) && (
        <p className={cn('text-xs', exhausted ? 'text-danger' : 'text-fg-muted')}>
          {exhausted ? AI_USAGE_COPY.exhausted : AI_USAGE_COPY.low}
        </p>
      )}
    </div>
  );
}
