// Shared classes for form controls (TextField, TextArea, Select).
import { cn } from '@/lib/cn';

export const fieldLabelClasses = 'flex items-baseline justify-between gap-3 text-sm font-medium';

export function fieldControlClasses(hasError: boolean, className?: string): string {
  return cn(
    'w-full rounded-control border bg-surface-raised px-3.5 text-fg transition-colors',
    'placeholder:text-fg-subtle focus:border-purple focus:outline-none focus:ring-3 focus:ring-purple-soft',
    'disabled:cursor-not-allowed disabled:opacity-60',
    hasError ? 'border-danger' : 'border-line',
    className,
  );
}

/** ids for a control's hint and error text, and the aria-describedby that ties them together. */
export function fieldDescriptionIds(id: string, hint: unknown, error: unknown) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && !error && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  return { hintId, errorId, describedBy };
}
