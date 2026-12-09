import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Small text next to the label, e.g. "Optional". */
  labelAside?: ReactNode;
};

/** Labeled text input with hint and error text, wired up for screen readers. */
export function TextField({ label, hint, error, labelAside, className, id, ...props }: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className="flex items-baseline justify-between text-sm font-medium">
        <span>{label}</span>
        {labelAside && <span className="text-xs font-normal text-fg-subtle">{labelAside}</span>}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'h-11 w-full rounded-control border bg-surface-raised px-3.5 text-fg transition-colors',
          'placeholder:text-fg-subtle focus:border-purple focus:outline-none focus:ring-3 focus:ring-purple-soft',
          error ? 'border-danger' : 'border-line',
        )}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-fg-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
