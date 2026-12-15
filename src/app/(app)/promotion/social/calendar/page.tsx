import { SOCIAL_CALENDAR, SOCIAL_CALENDAR_PARAMS, SOCIAL_CALENDAR_VIEWS } from '@config/social';
import { SocialCalendar } from '@/components/social/SocialCalendar';
import { monthGrid } from '@/lib/calendar';
import { parseDay, weekOf } from '@/lib/social/schedule';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { calendarData } from '@/server/social/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Social Media Promotion → Calendar (month or week). */
export default async function SocialCalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const now = new Date();
  const view = SOCIAL_CALENDAR_VIEWS.find((v) => v.id === one(params[SOCIAL_CALENDAR_PARAMS.view]))?.id ?? 'month';
  const anchor = parseDay(one(params[SOCIAL_CALENDAR_PARAMS.date]), now.toISOString().slice(0, 10));
  const days = view === 'month' ? monthGrid(anchor.slice(0, 7), SOCIAL_CALENDAR.weekStartsOn).flat().map((d) => d.date) : weekOf(anchor, SOCIAL_CALENDAR.weekStartsOn);
  const data = await calendarData(band.id, days[0]!, days[days.length - 1]!);

  return (
    <SocialCalendar
      bandId={band.id}
      readOnly={readOnly}
      view={view}
      anchor={anchor}
      posts={data.posts}
      refs={data.refs}
      now={now.toISOString()}
    />
  );
}
