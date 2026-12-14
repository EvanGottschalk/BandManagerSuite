import { CALENDAR_PARAMS, CALENDAR_WEEK_STARTS_ON } from '@config/gigs';
import { GigCalendarView } from '@/components/gigs/GigCalendarView';
import { monthGrid, parseMonth } from '@/lib/calendar';
import { todayString } from '@/lib/gigs/gigs';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listBookingContactOptions, listGigsBetween, listVenueOptions } from '@/server/gigs/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Gigs → Calendar: one month (?month=YYYY-MM, default this month). */
export default async function GigCalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const today = todayString();
  const currentMonth = today.slice(0, 7);
  const month = parseMonth(one(params[CALENDAR_PARAMS.month]), currentMonth);
  const weeks = monthGrid(month, CALENDAR_WEEK_STARTS_ON);
  const first = weeks[0]![0]!.date;
  const last = weeks[weeks.length - 1]![6]!.date;

  const [gigs, venues, contacts] = await Promise.all([
    listGigsBetween(band.id, first, last),
    readOnly ? Promise.resolve([]) : listVenueOptions(band.id),
    readOnly ? Promise.resolve([]) : listBookingContactOptions(band.id),
  ]);

  return (
    <GigCalendarView
      key={band.id}
      bandId={band.id}
      readOnly={readOnly}
      month={month}
      currentMonth={currentMonth}
      weeks={weeks}
      today={today}
      gigs={gigs}
      venues={venues}
      contacts={contacts}
    />
  );
}
