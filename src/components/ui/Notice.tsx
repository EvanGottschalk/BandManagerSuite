import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const TONES = {
  danger: 'bg-danger-soft text-danger',
  success: 'bg-green-soft text-green',
  info: 'bg-surface-raised text-fg-muted border border-line',
} as const;

/** Inline message box: form errors, "Saved", read-only notes. Errors are announced to screen readers. */
export function Notice({
  tone,
  children,
  className,
}: {
  tone: keyof typeof TONES;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('rounded-control px-3.5 py-2.5 text-sm', TONES[tone], className)}
    >
      {children}
    </p>
  );
}
