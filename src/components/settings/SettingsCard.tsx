import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/cn';

/** One block of settings: a heading, a line of explanation, then the controls. */
export function SettingsCard({
  title,
  description,
  danger = false,
  aside,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  danger?: boolean; // Destructive actions (delete): outlined in the danger color
  aside?: ReactNode; // Shown next to the heading (a status chip)
  children?: ReactNode;
}) {
  const id = typeof title === 'string' ? `settings-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined;
  return (
    <Card className={cn('flex flex-col gap-4', danger && 'border-danger/50')} aria-labelledby={id} role="region">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={id} className={cn('text-lg font-semibold tracking-tight italic', danger && 'text-danger')}>
            {title}
          </h2>
          {description && <p className="mt-1 max-w-2xl text-sm text-fg-muted">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </Card>
  );
}
