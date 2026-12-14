import { GIG_STATUSES } from '@config/gigs';
import type { GigStatus } from '@/generated/prisma/enums';
import { cn } from '@/lib/cn';
import { statusInfo } from '@/lib/gigs/gigs';

type Tone = (typeof GIG_STATUSES)[number]['tone'];

// Chip styles per status tone. Text always carries the status, so color is never the only cue.
const CHIP: Record<Tone, string> = {
  muted: 'border-line text-fg-muted',
  outline: 'border-purple/50 text-fg',
  accent: 'border-transparent bg-purple-soft text-fg',
  positive: 'border-transparent bg-green-soft text-green',
  negative: 'border-line text-fg-subtle line-through',
};

// Marker dots (calendar, pipeline).
const DOT: Record<Tone, string> = {
  muted: 'bg-fg-subtle',
  outline: 'bg-purple/50',
  accent: 'bg-purple',
  positive: 'bg-green',
  negative: 'bg-danger',
};

export const statusDotClass = (status: GigStatus) => DOT[statusInfo(status).tone];

export function GigStatusChip({ status, className }: { status: GigStatus; className?: string }) {
  const info = statusInfo(status);
  return (
    <span
      className={cn('inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-medium', CHIP[info.tone], className)}
      title={info.hint}
    >
      {info.label}
    </span>
  );
}
