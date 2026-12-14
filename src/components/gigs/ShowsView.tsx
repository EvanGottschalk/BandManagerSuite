'use client';

import { CalendarDays, MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { GIG_COPY, GIGS_COPY } from '@config/copy';
import { BASE_CURRENCY } from '@config/finance';
import { GIG_STATUSES, SHOWS_PARAMS, SHOWS_WHEN, VENUE_ROUTE_PREFIX, type ShowsWhen } from '@config/gigs';
import { ICON_SIZE } from '@config/ui_config';
import type { GigStatus } from '@/generated/prisma/enums';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { StatTile } from '@/components/ui/StatTile';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { cn } from '@/lib/cn';
import { formatMoney, formatMonth, formatNumber } from '@/lib/format';
import type { GigPerformance } from '@/lib/gigs/gigs';
import type { BookingContactOption, GigView, VenueOption } from '@/server/gigs/queries';
import { GigDialog, type GigDialogTarget } from './GigDialog';
import { GigListItem } from './GigListItem';

/** Gigs → Shows: upcoming or past shows grouped by month, with past-show tiles. */
export function ShowsView({
  bandId,
  readOnly,
  hasAny,
  when,
  status,
  gigs,
  staleCount,
  stats,
  statsMonths,
  today,
  venues,
  contacts,
}: {
  bandId: string;
  readOnly: boolean;
  hasAny: boolean;
  when: ShowsWhen;
  status: GigStatus | null;
  gigs: GigView[];
  staleCount: number;
  stats: GigPerformance | null;
  statsMonths: number;
  today: string;
  venues: VenueOption[];
  contacts: BookingContactOption[];
}) {
  const { setParams, pending } = useQueryParams();
  const [dialog, setDialog] = useState<GigDialogTarget>(null);
  const close = useCallback(() => setDialog(null), []);

  const dialogEl = (
    <GigDialog bandId={bandId} target={dialog} venues={venues} contacts={contacts} onClose={close} />
  );

  if (!hasAny) {
    return (
      <Card>
        <EmptyState
          icon={CalendarDays}
          title={GIGS_COPY.emptyTitle}
          actions={
            !readOnly && (
              <>
                <Button onClick={() => setDialog({ gig: null })}>
                  <Plus size={ICON_SIZE.button} />
                  {GIGS_COPY.addGig}
                </Button>
                <Link href={VENUE_ROUTE_PREFIX} className={buttonClasses('secondary')}>
                  <MapPin size={ICON_SIZE.button} />
                  {GIGS_COPY.addVenue}
                </Link>
              </>
            )
          }
        >
          <p>{GIGS_COPY.emptyBody}</p>
        </EmptyState>
        {dialogEl}
      </Card>
    );
  }

  // Group by month, keeping the list's order.
  const groups: { month: string; gigs: GigView[] }[] = [];
  for (const g of gigs) {
    const month = g.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.gigs.push(g);
    else groups.push({ month, gigs: [g] });
  }

  return (
    <div className="flex flex-col gap-6" aria-busy={pending || undefined}>
      <div className="flex flex-wrap items-end gap-3">
        <fieldset className="flex flex-col">
          <legend className="mb-1.5 text-sm font-medium">{GIGS_COPY.whenLabel}</legend>
          <div className="flex gap-1 rounded-full border border-line p-1">
            {SHOWS_WHEN.map((w) => (
              <button
                key={w.id}
                type="button"
                aria-pressed={when === w.id}
                onClick={() => setParams({ [SHOWS_PARAMS.when]: w.id === SHOWS_WHEN[0].id ? null : w.id })}
                className={cn(
                  'h-8 cursor-pointer rounded-full px-3.5 text-sm font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple',
                  when === w.id ? 'bg-purple-soft text-fg' : 'text-fg-muted hover:text-fg',
                )}
              >
                {w.label}
              </button>
            ))}
          </div>
        </fieldset>
        <SelectField
          label={GIGS_COPY.statusFilter}
          options={[{ value: '', label: GIGS_COPY.allStatuses }, ...GIG_STATUSES.map((s) => ({ value: s.id, label: s.label }))]}
          value={status ?? ''}
          onChange={(e) => setParams({ [SHOWS_PARAMS.status]: e.target.value })}
          className="w-44"
        />
        {!readOnly && (
          <Button className="ml-auto" onClick={() => setDialog({ gig: null })}>
            <Plus size={ICON_SIZE.button} />
            {GIGS_COPY.addGig}
          </Button>
        )}
      </div>

      {when === 'upcoming' && staleCount > 0 && (
        <Notice tone="info" className="flex flex-wrap items-center justify-between gap-2">
          <span>{GIGS_COPY.stale(staleCount)}</span>
          <button
            type="button"
            onClick={() => setParams({ [SHOWS_PARAMS.when]: 'past', [SHOWS_PARAMS.status]: null })}
            className="cursor-pointer font-medium text-purple hover:underline"
          >
            {GIGS_COPY.showStale}
          </button>
        </Notice>
      )}

      {when === 'past' && stats && stats.played > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-fg-muted">{GIGS_COPY.statsHeading(statsMonths)}</h2>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label={GIGS_COPY.tiles.played} value={formatNumber(stats.played)} detail={GIGS_COPY.tiles.perMonth(stats.perMonth)} />
            <StatTile
              label={GIGS_COPY.tiles.avgTurnout}
              value={stats.avgAttendance === null ? GIGS_COPY.none : formatNumber(stats.avgAttendance)}
            />
            <StatTile
              label={GIGS_COPY.tiles.avgSold}
              value={stats.avgSellThrough === null ? GIGS_COPY.none : GIG_COPY.percent(stats.avgSellThrough)}
            />
            <StatTile
              label={GIGS_COPY.tiles.netPerShow}
              value={stats.netPerGig === null ? GIGS_COPY.none : formatMoney(stats.netPerGig, BASE_CURRENCY)}
              detail={stats.withMoney ? GIGS_COPY.tiles.netPerShowDetail(stats.withMoney) : undefined}
            />
          </dl>
        </section>
      )}

      {gigs.length === 0 ? (
        <Card>
          <p className="text-sm text-fg-muted">
            {status ? GIGS_COPY.noMatches : when === 'upcoming' ? GIGS_COPY.upcomingEmpty : GIGS_COPY.pastEmpty}
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-6" aria-label={GIGS_COPY.listLabel}>
          {groups.map((group) => (
            <section key={group.month} className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-fg-muted">{formatMonth(group.month, 'long')}</h2>
              <Card className="p-0 sm:p-0">
                <ul className="divide-y divide-line">
                  {group.gigs.map((g) => (
                    <li key={g.id}>
                      <GigListItem gig={g} today={today} />
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
      {dialogEl}
    </div>
  );
}
