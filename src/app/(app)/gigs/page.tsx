import { GIG_STATUSES, SHOWS_PARAMS, SHOWS_STATS_MONTHS, SHOWS_WHEN } from '@config/gigs';
import { ShowsView } from '@/components/gigs/ShowsView';
import { monthStart } from '@/lib/finance/summary';
import { summarizePerformance, todayString } from '@/lib/gigs/gigs';
import { monthsBack } from '@/lib/music/stats';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import {
  countGigs,
  countStaleGigs,
  listBookingContactOptions,
  listGigs,
  listVenueOptions,
  loadPlayedGigs,
} from '@/server/gigs/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Gigs → Shows: upcoming or past shows. */
export default async function ShowsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const when = SHOWS_WHEN.find((w) => w.id === one(params[SHOWS_PARAMS.when]))?.id ?? SHOWS_WHEN[0].id;
  const status = GIG_STATUSES.find((s) => s.id === one(params[SHOWS_PARAMS.status]))?.id ?? null;
  const now = new Date();
  const today = todayString(now);

  const [total, gigs, staleCount, played, venues, contacts] = await Promise.all([
    countGigs(band.id),
    listGigs(band.id, { when, status, today }),
    countStaleGigs(band.id, today),
    when === 'past' ? loadPlayedGigs(band.id, monthStart(monthsBack(SHOWS_STATS_MONTHS, now))) : Promise.resolve(null),
    readOnly ? Promise.resolve([]) : listVenueOptions(band.id),
    readOnly ? Promise.resolve([]) : listBookingContactOptions(band.id),
  ]);

  return (
    <ShowsView
      key={band.id}
      bandId={band.id}
      readOnly={readOnly}
      hasAny={total > 0}
      when={when}
      status={status}
      gigs={gigs}
      staleCount={staleCount}
      stats={played ? summarizePerformance(played, SHOWS_STATS_MONTHS) : null}
      statsMonths={SHOWS_STATS_MONTHS}
      today={today}
      venues={venues}
      contacts={contacts}
    />
  );
}
