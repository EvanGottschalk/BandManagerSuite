'use client';

import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { CALENDAR_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import type { CalendarDay } from '@/lib/calendar';
import { cn } from '@/lib/cn';
import { formatDay, formatMonth, formatWeekday } from '@/lib/format';
import { Button } from './Button';

export type CalendarEvent = {
  id: string;
  date: string; // YYYY-MM-DD
  label: string;
  detail?: string; // Shown in the phone agenda
  href: string;
  dotClassName: string; // Color of the event's marker
  muted?: boolean; // e.g. cancelled
};

const dayDate = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * A month: a grid of weeks from `sm` up, an agenda list on phones. Used by Gigs (and the
 * Social content calendar later). Navigation is up to the parent (usually a URL param).
 */
export function MonthCalendar({
  month,
  weeks,
  today,
  events,
  maxPerDay,
  onPrevious,
  onNext,
  onToday,
  onAddDay,
  emptyText,
  busy,
}: {
  emptyText: string; // Phone agenda, when the month has no events
  month: string; // YYYY-MM
  weeks: CalendarDay[][];
  today: string;
  events: CalendarEvent[];
  maxPerDay: number;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  onAddDay?: (day: string) => void;
  busy?: boolean;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const byDay = new Map<string, CalendarEvent[]>();
  for (const e of events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const title = formatMonth(month, 'long');
  const inMonth = [...byDay.keys()].filter((d) => d.startsWith(month)).sort();

  return (
    <div className="flex flex-col gap-4" aria-busy={busy || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold italic tracking-tight" aria-live="polite">
          {title}
        </h2>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={onPrevious} aria-label={CALENDAR_COPY.previous}>
            <ChevronLeft size={ICON_SIZE.button} />
          </Button>
          <Button variant="secondary" size="sm" onClick={onToday}>
            {CALENDAR_COPY.today}
          </Button>
          <Button variant="ghost" size="sm" onClick={onNext} aria-label={CALENDAR_COPY.next}>
            <ChevronRight size={ICON_SIZE.button} />
          </Button>
        </div>
      </div>

      {/* sm and up: month grid */}
      <table className="hidden w-full table-fixed border-collapse text-sm sm:table" aria-label={CALENDAR_COPY.gridLabel(title)}>
        <thead>
          <tr>
            {weeks[0]!.map((d) => (
              <th key={d.date} scope="col" className="pb-2 text-left text-xs font-medium text-fg-subtle">
                <abbr title={formatWeekday(d.date, 'long')} className="no-underline">
                  {formatWeekday(d.date)}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]!.date}>
              {week.map((d) => {
                const list = byDay.get(d.date) ?? [];
                const open = expanded === d.date;
                const shown = open ? list : list.slice(0, maxPerDay);
                const isToday = d.date === today;
                return (
                  <td
                    key={d.date}
                    className={cn('group h-28 border border-line p-1.5 align-top', !d.inMonth && 'bg-surface-hover/40')}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={cn(
                          'inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                          isToday ? 'bg-purple font-semibold text-on-purple' : d.inMonth ? 'text-fg-muted' : 'text-fg-subtle',
                        )}
                        aria-current={isToday ? 'date' : undefined}
                      >
                        {Number(d.date.slice(8))}
                      </span>
                      {onAddDay && (
                        <button
                          type="button"
                          onClick={() => onAddDay(d.date)}
                          aria-label={CALENDAR_COPY.addOnDay(formatDay(dayDate(d.date)))}
                          className={cn(
                            'inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-fg-subtle',
                            'opacity-0 group-hover:opacity-100 hover:bg-surface-hover hover:text-fg focus-visible:opacity-100',
                            'focus-visible:outline-2 focus-visible:outline-purple',
                          )}
                        >
                          <Plus size={ICON_SIZE.chip} />
                        </button>
                      )}
                    </div>
                    <ul className="flex flex-col gap-1">
                      {shown.map((e) => (
                        <li key={e.id}>
                          <EventLink event={e} />
                        </li>
                      ))}
                    </ul>
                    {list.length > maxPerDay && (
                      <button
                        type="button"
                        onClick={() => setExpanded(open ? null : d.date)}
                        aria-expanded={open}
                        className="mt-1 cursor-pointer px-1.5 text-xs text-fg-muted hover:text-fg"
                      >
                        {open ? CALENDAR_COPY.less : CALENDAR_COPY.more(list.length - maxPerDay)}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phones: agenda */}
      <div className="sm:hidden">
        {inMonth.length === 0 ? (
          <p className="text-sm text-fg-muted">{emptyText}</p>
        ) : (
          <ol className="flex flex-col gap-4">
            {inMonth.map((day) => (
              <li key={day}>
                <h3 className={cn('mb-1.5 text-sm font-semibold', day === today && 'text-purple')}>{formatDay(dayDate(day))}</h3>
                <ul className="flex flex-col gap-1.5">
                  {byDay.get(day)!.map((e) => (
                    <li key={e.id}>
                      <Link
                        href={e.href}
                        className="flex items-center gap-2.5 rounded-control border border-line px-3 py-2.5 hover:bg-surface-hover"
                      >
                        <span className={cn('size-2.5 shrink-0 rounded-full', e.dotClassName)} aria-hidden />
                        <span className={cn('min-w-0 flex-1', e.muted && 'text-fg-subtle line-through')}>
                          <span className="block truncate text-sm font-medium">{e.label}</span>
                          {e.detail && <span className="block truncate text-xs text-fg-muted">{e.detail}</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function EventLink({ event }: { event: CalendarEvent }) {
  return (
    <Link
      href={event.href}
      title={CALENDAR_COPY.eventTitle(event.label, event.detail ?? null)}
      className={cn(
        'flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs hover:bg-surface-hover',
        'focus-visible:outline-2 focus-visible:outline-purple',
      )}
    >
      <span className={cn('size-2 shrink-0 rounded-full', event.dotClassName)} aria-hidden />
      <span className={cn('truncate', event.muted && 'text-fg-subtle line-through')}>{event.label}</span>
      {event.detail && <span className="sr-only">{CALENDAR_COPY.eventTitle('', event.detail)}</span>}
    </Link>
  );
}
