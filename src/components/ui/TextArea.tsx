import { useId, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { FieldText } from './FieldText';
import { fieldControlClasses, fieldDescriptionIds, fieldLabelClasses } from './fieldStyles';

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  labelAside?: ReactNode;
  /** Controls under the textarea, right-aligned (e.g. AI buttons). */
  footer?: ReactNode;
};

/** Labeled multi-line input with hint and error text, and an optional footer for actions. */
export function TextArea({ label, hint, error, labelAside, footer, className, id, ...props }: TextAreaProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const { hintId, errorId, describedBy } = fieldDescriptionIds(inputId, hint, error);

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={inputId} className={fieldLabelClasses}>
        <span>{label}</span>
        {labelAside && <span className="text-xs font-normal text-fg-subtle">{labelAside}</span>}
      </label>
      <textarea
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={fieldControlClasses(Boolean(error), 'resize-y py-2.5 leading-relaxed')}
        {...props}
      />
      {(hint || error || footer) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <FieldText hint={hint} error={error} hintId={hintId} errorId={errorId} />
          {footer && <div className="flex shrink-0 flex-wrap gap-2 sm:ml-auto">{footer}</div>}
        </div>
      )}
    </div>
  );
}
