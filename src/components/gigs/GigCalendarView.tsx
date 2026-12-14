'use client';

import { useCallback, useState } from 'react';
import { CALENDAR_COPY } from '@config/copy';
import { CALENDAR_MAX_EVENTS_PER_DAY, CALENDAR_PARAMS, GIG_ROUTE_PREFIX, GIG_STATUSES } from '@config/gigs';
import { Card } from '@/components/ui/Card';
import { MonthCalendar } from '@/components/ui/MonthCalendar';
import type { CalendarDay } from '@/lib/calendar';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { addMonths } from '@/lib/finance/projection';
import { cn } from '@/lib/cn';
import { statusInfo } from '@/lib/gigs/gigs';
import type { BookingContactOption, GigView, VenueOption } from '@/server/gigs/queries';
import { GigDialog, type GigDialogTarget } from './GigDialog';
import { statusDotClass } from './GigStatusChip';

/** Gigs → Calendar: a month of shows. Click a day's + to add a gig on it. */
export function GigCalendarView({
  bandId,
  readOnly,
  month,
  currentMonth,
  weeks,
  today,
  gigs,
  venues,
  contacts,
}: {
  bandId: string;
  readOnly: boolean;
  month: string;
  currentMonth: string;
  weeks: CalendarDay[][];
  today: string;
  gigs: GigView[];
  venues: VenueOption[];
  contacts: BookingContactOption[];
}) {
  const { setParams, pending } = useQueryParams();
  const [dialog, setDialog] = useState<GigDialogTarget>(null);
  const close = useCallback(() => setDialog(null), []);
  const go = (target: string) => setParams({ [CALENDAR_PARAMS.month]: target === currentMonth ? null : target });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <MonthCalendar
          month={month}
          weeks={weeks}
          today={today}
          maxPerDay={CALENDAR_MAX_EVENTS_PER_DAY}
          emptyText={CALENDAR_COPY.empty}
          busy={pending}
          onPrevious={() => go(addMonths(month, -1))}
          onNext={() => go(addMonths(month, 1))}
          onToday={() => go(currentMonth)}
          onAddDay={readOnly ? undefined : (date) => setDialog({ gig: null, date })}
          events={gigs.map((g) => ({
            id: g.id,
            date: g.date,
            label: g.name,
            detail: [statusInfo(g.status).label, g.title ? g.venueName : null, g.city].filter(Boolean).join(' · '),
            href: `${GIG_ROUTE_PREFIX}/${g.id}`,
            dotClassName: statusDotClass(g.status),
            muted: g.status === 'cancelled',
          }))}
        />
      </Card>
      <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label={CALENDAR_COPY.legend}>
        {GIG_STATUSES.map((s) => (
          <li key={s.id} className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
            <span className={cn('size-2 rounded-full', statusDotClass(s.id))} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>
      <GigDialog bandId={bandId} target={dialog} venues={venues} contacts={contacts} onClose={close} />
    </div>
  );
}
