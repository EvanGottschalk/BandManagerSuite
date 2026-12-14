import Link from 'next/link';
import { GIGS_COPY } from '@config/copy';
import { BASE_CURRENCY } from '@config/finance';
import { GIG_BILLINGS, GIG_ROUTE_PREFIX } from '@config/gigs';
import { cn } from '@/lib/cn';
import { formatClock, formatMoney, formatMonthName, formatNumber, formatWeekday } from '@/lib/format';
import { isUpcoming, sellThrough, statusInfo } from '@/lib/gigs/gigs';
import type { GigView } from '@/server/gigs/queries';
import { GigStatusChip } from './GigStatusChip';

/** One gig in a list: date block, name, where, status, and (once played) turnout and net. */
export function GigListItem({ gig, today, showVenue = true }: { gig: GigView; today: string; showVenue?: boolean }) {
  const past = !isUpcoming(gig.date, today);
  const stale = past && statusInfo(gig.status).open;
  const billing = GIG_BILLINGS.find((b) => b.id === gig.billing)?.label;
  const sold = sellThrough(gig.ticketsSold, gig.capacity);
  const where = [showVenue && gig.title ? gig.venueName : null, gig.place, billing, gig.setTime ? GIGS_COPY.setAt(formatClock(gig.setTime)) : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Link
      href={`${GIG_ROUTE_PREFIX}/${gig.id}`}
      className={cn(
        'flex items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-hover sm:px-5',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple',
      )}
    >
      <div className="flex w-12 shrink-0 flex-col items-center rounded-control border border-line py-1 text-center" aria-hidden>
        <span className="text-[0.65rem] font-medium text-fg-subtle uppercase">{formatWeekday(gig.date)}</span>
        <span className="text-lg leading-tight font-semibold tabular-nums">{Number(gig.date.slice(8))}</span>
        <span className="text-[0.65rem] text-fg-subtle uppercase">{formatMonthName(gig.date)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn('truncate font-medium', gig.status === 'cancelled' && 'text-fg-subtle line-through')}>{gig.name}</p>
        {where && <p className="truncate text-xs text-fg-muted">{where}</p>}
        {stale && <p className="mt-0.5 text-xs font-medium text-purple">{GIGS_COPY.staleBadge}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <GigStatusChip status={gig.status} />
        {gig.ticketsSold !== null && (
          <span className="text-xs text-fg-muted tabular-nums">
            {GIGS_COPY.turnout(
              formatNumber(gig.ticketsSold),
              gig.capacity ? formatNumber(gig.capacity) : null,
              sold === null ? null : String(Math.round(sold)),
            )}
          </span>
        )}
        {gig.money && gig.money.entries > 0 && (
          <span className={cn('text-xs font-medium tabular-nums', gig.money.net >= 0 ? 'text-green' : 'text-danger')}>
            {formatMoney(gig.money.net, BASE_CURRENCY)}
          </span>
        )}
      </div>
    </Link>
  );
}
