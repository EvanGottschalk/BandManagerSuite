import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Outlined surface. Cards use a hairline border instead of a drop shadow. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-card border border-line bg-surface p-5 sm:p-6', className)}
      {...props}
    />
  );
}
