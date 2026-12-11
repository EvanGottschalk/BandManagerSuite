import { useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { FieldText } from './FieldText';
import { fieldControlClasses, fieldDescriptionIds, fieldLabelClasses } from './fieldStyles';

export type SelectOption = { value: string; label: string };

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode;
  options: readonly SelectOption[];
  hint?: ReactNode;
  error?: string;
  labelAside?: ReactNode;
  /** Hides the label visually (still read by screen readers), for compact filter rows. */
  hideLabel?: boolean;
};

/** Labeled native select with hint and error text. */
export function SelectField({
  label,
  options,
  hint,
  error,
  labelAside,
  hideLabel,
  className,
  id,
  ...props
}: SelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const { hintId, errorId, describedBy } = fieldDescriptionIds(selectId, hint, error);

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={selectId} className={cn(fieldLabelClasses, hideLabel && 'sr-only')}>
        <span>{label}</span>
        {labelAside && <span className="text-xs font-normal text-fg-subtle">{labelAside}</span>}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={fieldControlClasses(Boolean(error), 'h-11 pr-8')}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldText hint={hint} error={error} hintId={hintId} errorId={errorId} />
    </div>
  );
}
