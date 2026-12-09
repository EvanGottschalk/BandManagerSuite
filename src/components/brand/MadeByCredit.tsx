import { NIGHT_DELAY_URL } from '@config/external_links';
import { MADE_BY_CREDIT } from '@config/site_metadata';
import { cn } from '@/lib/cn';

/** "Made by Night Delay". Links out when NIGHT_DELAY_URL is set, otherwise plain text. */
export function MadeByCredit({ className }: { className?: string }) {
  const name = <span className="font-semibold italic text-fg-muted">{MADE_BY_CREDIT.name}</span>;
  return (
    <p className={cn('text-xs text-fg-subtle', className)}>
      {MADE_BY_CREDIT.prefix}{' '}
      {NIGHT_DELAY_URL ? (
        <a
          href={NIGHT_DELAY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-purple hover:underline"
        >
          {name}
        </a>
      ) : (
        name
      )}
    </p>
  );
}
