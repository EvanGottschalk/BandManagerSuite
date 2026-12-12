import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Card } from './Card';

/** A label and one big number. Use inside a <dl>. */
export function StatTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="mt-1 truncate text-xl font-semibold tabular-nums" title={value}>
        {value}
      </dd>
      {detail && <dd className="mt-0.5 truncate text-xs text-fg-muted">{detail}</dd>}
    </div>
  );
}

/** A card with a heading, for one chart or table. */
export function ChartCard({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold italic tracking-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
}
