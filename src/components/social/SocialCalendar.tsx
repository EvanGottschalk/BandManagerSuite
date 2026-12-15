'use client';

import { ChevronLeft, ChevronRight, Disc3, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition, type DragEvent } from 'react';
import { CALENDAR_COPY, SOCIAL_CALENDAR_COPY } from '@config/copy';
import {
  SOCIAL_CALENDAR,
  SOCIAL_CALENDAR_PARAMS,
  SOCIAL_CALENDAR_VIEWS,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_ROUTE_PREFIX,
} from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { monthGrid, type CalendarDay } from '@/lib/calendar';
import { cn } from '@/lib/cn';
import { useHydrated } from '@/lib/client/useHydrated';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { formatDay, formatMonth, formatWeekday } from '@/lib/format';
import { isEditable, platformInfo, postStatusInfo } from '@/lib/social/posts';
import { localClock, localDay, moveToDay, shiftDay, weekOf } from '@/lib/social/schedule';
import { reschedulePostAction } from '@/server/social/actions';
import type { CalendarPost, CalendarRef } from '@/server/social/queries';
import { PlatformDot } from './PlatformBadge';

type View = (typeof SOCIAL_CALENDAR_VIEWS)[number]['id'];
type Props = {
  bandId: string;
  readOnly: boolean;
  view: View;
  anchor: string; // YYYY-MM-DD
  posts: CalendarPost[];
  refs: CalendarRef[];
  now: string; // ISO from the server
};

const DRAG_TYPE = 'text/x-bms-post';
const dayDate = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * Social → Calendar: posts by day in the viewer's time zone (so it renders after hydration),
 * with gigs and releases for reference. Drag a post to another day to move it (same time).
 */
export function SocialCalendar({ bandId, readOnly, view, anchor, posts, refs, now }: Props) {
  const hydrated = useHydrated();
  const { setParams, pending } = useQueryParams();
  const [moved, setMoved] = useState<Record<string, string>>({}); // Optimistic: postId → new ISO time
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const today = hydrated ? localDay(new Date(now)) : now.slice(0, 10);
  const month = anchor.slice(0, 7);
  const weeks: CalendarDay[][] =
    view === 'month' ? monthGrid(month, SOCIAL_CALENDAR.weekStartsOn) : [weekOf(anchor, SOCIAL_CALENDAR.weekStartsOn).map((date) => ({ date, inMonth: true }))];

  const byDay = new Map<string, (CalendarPost & { time: string })[]>();
  if (hydrated) {
    for (const p of posts) {
      const at = new Date(moved[p.id] ?? p.at);
      const day = localDay(at);
      byDay.set(day, [...(byDay.get(day) ?? []), { ...p, at: at.toISOString(), time: localClock(at) }]);
    }
    for (const list of byDay.values()) list.sort((a, b) => a.at.localeCompare(b.at));
  }
  const refsByDay = new Map<string, CalendarRef[]>();
  for (const r of refs) refsByDay.set(r.date, [...(refsByDay.get(r.date) ?? []), r]);

  const canDrag = (p: CalendarPost) => !readOnly && isEditable(p.status) && p.status !== 'failed';

  function go(next: string) {
    setParams({ [SOCIAL_CALENDAR_PARAMS.date]: next });
  }
  function step(by: number) {
    if (view === 'week') return go(shiftDay(anchor, by * 7));
    const [y, m] = month.split('-').map(Number) as [number, number];
    const d = new Date(Date.UTC(y, m - 1 + by, 1));
    go(d.toISOString().slice(0, 10));
  }

  function onDrop(e: DragEvent, day: string) {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData(DRAG_TYPE);
    const post = posts.find((p) => p.id === id);
    if (!post) return;
    const target = moveToDay(new Date(moved[id] ?? post.at), day);
    if (!target || localDay(new Date(moved[id] ?? post.at)) === day) return;
    setError(null);
    const before = moved[id];
    setMoved((m) => ({ ...m, [id]: target.toISOString() }));
    startTransition(async () => {
      const result = await reschedulePostAction(bandId, id, target.toISOString());
      if (!result.ok) {
        setError(result.error);
        setMoved((m) => {
          const next = { ...m };
          if (before) next[id] = before;
          else delete next[id];
          return next;
        });
      }
    });
  }

  const dropProps = (day: string) =>
    readOnly
      ? {}
      : {
          onDragOver: (e: DragEvent) => {
            if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dragOver !== day) setDragOver(day);
          },
          onDragLeave: () => setDragOver((d) => (d === day ? null : d)),
          onDrop: (e: DragEvent) => onDrop(e, day),
        };

  const title = view === 'month' ? formatMonth(month, 'long') : SOCIAL_CALENDAR_COPY.weekOf(formatDay(dayDate(weeks[0]![0]!.date)));
  const visibleDays = weeks.flat().filter((d) => d.inMonth).map((d) => d.date);
  const agendaDays = visibleDays.filter((d) => byDay.has(d) || refsByDay.has(d));

  return (
    <div className="flex flex-col gap-4" aria-busy={pending || busy || !hydrated || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold italic tracking-tight" aria-live="polite">
          {title}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={SOCIAL_CALENDAR_COPY.views} className="flex rounded-full border border-line p-0.5">
            {SOCIAL_CALENDAR_VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={v.id === view}
                onClick={() => setParams({ [SOCIAL_CALENDAR_PARAMS.view]: v.id })}
                className={cn(
                  'h-7 cursor-pointer rounded-full px-3 text-sm focus-visible:outline-2 focus-visible:outline-purple',
                  v.id === view ? 'bg-purple-soft text-fg' : 'text-fg-muted hover:text-fg',
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={() => step(-1)} aria-label={view === 'month' ? CALENDAR_COPY.previous : SOCIAL_CALENDAR_COPY.previousWeek}>
            <ChevronLeft size={ICON_SIZE.button} />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => go(today)}>
            {CALENDAR_COPY.today}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => step(1)} aria-label={view === 'month' ? CALENDAR_COPY.next : SOCIAL_CALENDAR_COPY.nextWeek}>
            <ChevronRight size={ICON_SIZE.button} />
          </Button>
        </div>
      </div>

      {error && <Notice tone="danger">{error}</Notice>}
      {!readOnly && <p className="hidden text-xs text-fg-muted sm:block">{SOCIAL_CALENDAR_COPY.dragHint}</p>}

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
                const dayRefs = refsByDay.get(d.date) ?? [];
                const max = view === 'week' ? Infinity : SOCIAL_CALENDAR.maxPerDay;
                const open = expanded === d.date;
                const shown = open ? list : list.slice(0, max);
                const isToday = d.date === today;
                return (
                  <td
                    key={d.date}
                    {...dropProps(d.date)}
                    className={cn(
                      'border border-line p-1.5 align-top',
                      view === 'week' ? 'h-72' : 'h-28',
                      !d.inMonth && 'bg-surface-hover/40',
                      dragOver === d.date && 'bg-purple-soft',
                    )}
                  >
                    <span
                      className={cn(
                        'mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                        isToday ? 'bg-purple font-semibold text-on-purple' : d.inMonth ? 'text-fg-muted' : 'text-fg-subtle',
                      )}
                      aria-current={isToday ? 'date' : undefined}
                    >
                      {Number(d.date.slice(8))}
                    </span>
                    <ul className="flex flex-col gap-1">
                      {dayRefs.map((r) => (
                        <li key={r.id}>
                          <RefLink item={r} />
                        </li>
                      ))}
                      {shown.map((p) => (
                        <li key={p.id}>
                          <PostChip post={p} draggable={canDrag(p)} />
                        </li>
                      ))}
                    </ul>
                    {list.length > max && (
                      <button
                        type="button"
                        onClick={() => setExpanded(open ? null : d.date)}
                        aria-expanded={open}
                        className="mt-1 cursor-pointer px-1.5 text-xs text-fg-muted hover:text-fg"
                      >
                        {open ? CALENDAR_COPY.less : CALENDAR_COPY.more(list.length - max)}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phones: agenda (no dragging; change the time on the post) */}
      <div className="sm:hidden">
        {hydrated && agendaDays.length === 0 ? (
          <p className="text-sm text-fg-muted">{view === 'month' ? SOCIAL_CALENDAR_COPY.empty : SOCIAL_CALENDAR_COPY.emptyWeek}</p>
        ) : (
          <ol className="flex flex-col gap-4">
            {agendaDays.map((day) => (
              <li key={day}>
                <h3 className={cn('mb-1.5 text-sm font-semibold', day === today && 'text-purple')}>{formatDay(dayDate(day))}</h3>
                <ul className="flex flex-col gap-1.5">
                  {(refsByDay.get(day) ?? []).map((r) => (
                    <li key={r.id}>
                      <RefLink item={r} />
                    </li>
                  ))}
                  {(byDay.get(day) ?? []).map((p) => (
                    <li key={p.id}>
                      <PostChip post={p} draggable={false} roomy />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-fg-muted" aria-label={SOCIAL_CALENDAR_COPY.legend}>
        {SOCIAL_PLATFORMS.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5">
            <PlatformDot platform={p.id} />
            {p.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <Ticket size={ICON_SIZE.chip} />
          {SOCIAL_CALENDAR_COPY.gig}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Disc3 size={ICON_SIZE.chip} />
          {SOCIAL_CALENDAR_COPY.release}
        </span>
      </div>
    </div>
  );
}

function PostChip({ post, draggable, roomy }: { post: CalendarPost & { time: string }; draggable: boolean; roomy?: boolean }) {
  const status = postStatusInfo(post.status);
  const label = post.label || platformInfo(post.platform).label;
  return (
    <Link
      href={`${SOCIAL_POST_ROUTE_PREFIX}/${post.id}`}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, post.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      title={`${platformInfo(post.platform).label} · ${status.label} · ${post.time} · ${label}`}
      className={cn(
        'flex items-center gap-1.5 rounded-md border border-transparent text-xs hover:bg-surface-hover',
        'focus-visible:outline-2 focus-visible:outline-purple',
        roomy ? 'border-line px-3 py-2.5' : 'px-1.5 py-1',
        draggable && 'cursor-grab active:cursor-grabbing',
        post.status === 'draft' && 'border-dashed border-line',
        post.status === 'failed' && 'text-danger',
      )}
    >
      <PlatformDot platform={post.platform} className="size-2" />
      <span className="shrink-0 tabular-nums text-fg-muted">{post.time}</span>
      <span className={cn('truncate', post.status === 'posted' && 'text-fg-muted')}>{label}</span>
      <span className="sr-only">{status.label}</span>
    </Link>
  );
}

function RefLink({ item }: { item: CalendarRef }) {
  const Icon = item.kind === 'gig' ? Ticket : Disc3;
  return (
    <Link
      href={item.href}
      title={`${item.kind === 'gig' ? SOCIAL_CALENDAR_COPY.gig : SOCIAL_CALENDAR_COPY.release}: ${item.label}`}
      className="flex items-center gap-1.5 rounded-md bg-surface-raised px-1.5 py-1 text-xs text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-purple"
    >
      <Icon size={ICON_SIZE.chip} className="shrink-0" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}
