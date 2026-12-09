import { SITE_NAME, WORDMARK } from '@config/site_metadata';
import { cn } from '@/lib/cn';

/**
 * BandManagerSuite wordmark: italic text in a thin pill outline, after the Night Delay logo.
 * `compact` shows only the monogram (collapsed sidebar).
 */
export function Wordmark({
  compact = false,
  size = 'md',
  className,
}: {
  compact?: boolean;
  size?: 'md' | 'lg';
  className?: string;
}) {
  return (
    <span
      aria-label={SITE_NAME}
      className={cn(
        'inline-flex items-center rounded-full border-brand border-line-strong font-semibold italic tracking-tight whitespace-nowrap select-none',
        size === 'lg' ? 'px-5 py-1.5 text-2xl' : 'px-3.5 py-1 text-base',
        className,
      )}
    >
      {compact ? (
        <span aria-hidden>{WORDMARK.monogram}</span>
      ) : (
        <span aria-hidden>
          {WORDMARK.primary}
          <span className="text-purple">{WORDMARK.secondary}</span>
        </span>
      )}
    </span>
  );
}
