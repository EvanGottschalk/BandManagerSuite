import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { FieldText } from './FieldText';
import { fieldControlClasses, fieldDescriptionIds, fieldLabelClasses } from './fieldStyles';

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Small text next to the label, e.g. "Optional". */
  labelAside?: ReactNode;
  /** Keep the label for screen readers only (search boxes, filter bars). */
  hideLabel?: boolean;
};

/** Labeled text input with hint and error text, wired up for screen readers. */
export function TextField({ label, hint, error, labelAside, hideLabel, className, id, ...props }: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const { hintId, errorId, describedBy } = fieldDescriptionIds(inputId, hint, error);

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className={cn(fieldLabelClasses, hideLabel && 'sr-only')}>
        <span>{label}</span>
        {labelAside && <span className="text-xs font-normal text-fg-subtle">{labelAside}</span>}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={fieldControlClasses(Boolean(error), 'h-11')}
        {...props}
      />
      <FieldText hint={hint} error={error} hintId={hintId} errorId={errorId} />
    </div>
  );
}
