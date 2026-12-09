import type { ReactNode } from 'react';

/** Hint (when there's no error) or error text under a form control. */
export function FieldText({
  hint,
  error,
  hintId,
  errorId,
}: {
  hint?: ReactNode;
  error?: string;
  hintId: string;
  errorId: string;
}) {
  if (error) {
    return (
      <p id={errorId} className="text-xs text-danger">
        {error}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={hintId} className="text-xs text-fg-subtle">
        {hint}
      </p>
    );
  }
  return null;
}
