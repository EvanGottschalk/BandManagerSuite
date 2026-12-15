import { cn } from '@/lib/cn';

export type ChipTone = 'muted' | 'outline' | 'accent' | 'positive' | 'negative' | 'danger';

// Status chip styles (gig statuses, outreach stages, social posts). Text always carries the
// status, so color is never the only cue. `negative` is closed (struck through); `danger` needs attention.
const CHIP: Record<ChipTone, string> = {
  muted: 'border-line text-fg-muted',
  outline: 'border-purple/50 text-fg',
  accent: 'border-transparent bg-purple-soft text-fg',
  positive: 'border-transparent bg-green-soft text-green',
  negative: 'border-line text-fg-subtle line-through',
  danger: 'border-transparent bg-danger-soft text-danger',
};

// Marker dots (calendar, pipeline) in the same tones.
export const TONE_DOT: Record<ChipTone, string> = {
  muted: 'bg-fg-subtle',
  outline: 'bg-purple/50',
  accent: 'bg-purple',
  positive: 'bg-green',
  negative: 'bg-danger',
  danger: 'bg-danger',
};

export function ToneChip({ tone, label, hint, className }: { tone: ChipTone; label: string; hint?: string; className?: string }) {
  return (
    <span
      className={cn('inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-medium', CHIP[tone], className)}
      title={hint}
    >
      {label}
    </span>
  );
}
