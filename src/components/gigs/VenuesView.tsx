'use client';

import { MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { VENUE_COPY } from '@config/copy';
import { VENUE_ROUTE_PREFIX } from '@config/gigs';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { TextField } from '@/components/ui/TextField';
import { formatDay, formatNumber } from '@/lib/format';
import type { VenueSummary } from '@/server/gigs/queries';
import { VenueForm } from './VenueForm';

const dayText = (day: string | null) => (day ? formatDay(new Date(`${day}T00:00:00Z`)) : VENUE_COPY.none);

/** Gigs → Venues: every saved venue, searchable, with show counts. */
export function VenuesView({ bandId, readOnly, venues }: { bandId: string; readOnly: boolean; venues: VenueSummary[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const close = useCallback(() => setAdding(false), []);
  const onSaved = useCallback(
    (venueId: string) => {
      setAdding(false);
      router.push(`${VENUE_ROUTE_PREFIX}/${venueId}`);
    },
    [router],
  );

  const q = query.trim().toLowerCase();
  const shown = q ? venues.filter((v) => [v.name, v.place].some((s) => s?.toLowerCase().includes(q))) : venues;
  const form = (
    <Modal open={adding} onOpenChange={setAdding} title={VENUE_COPY.dialogAddTitle}>
      {adding && <VenueForm bandId={bandId} venue={null} onSaved={onSaved} onCancel={close} />}
    </Modal>
  );

  if (venues.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={MapPin}
          title={VENUE_COPY.emptyTitle}
          actions={
            !readOnly && (
              <Button onClick={() => setAdding(true)}>
                <Plus size={ICON_SIZE.button} />
                {VENUE_COPY.add}
              </Button>
            )
          }
        >
          <p>{VENUE_COPY.emptyBody}</p>
        </EmptyState>
        {form}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          type="search"
          label={VENUE_COPY.searchLabel}
          placeholder={VENUE_COPY.searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full sm:w-72"
        />
        {!readOnly && (
          <Button className="ml-auto" onClick={() => setAdding(true)}>
            <Plus size={ICON_SIZE.button} />
            {VENUE_COPY.add}
          </Button>
        )}
      </div>

      <Card className="p-0 sm:p-0">
        {shown.length === 0 ? (
          <p className="p-6 text-sm text-fg-muted">{VENUE_COPY.noMatches}</p>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-fg-subtle">
                  <tr className="border-b border-line">
                    <th scope="col" className="px-5 py-3 font-medium">{VENUE_COPY.columns.name}</th>
                    <th scope="col" className="px-3 py-3 font-medium">{VENUE_COPY.columns.place}</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">{VENUE_COPY.columns.capacity}</th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">{VENUE_COPY.columns.shows}</th>
                    <th scope="col" className="px-3 py-3 font-medium">{VENUE_COPY.columns.lastPlayed}</th>
                    <th scope="col" className="px-5 py-3 font-medium">{VENUE_COPY.columns.next}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((v) => (
                    <tr key={v.id} className="border-b border-line/60 last:border-0 hover:bg-surface-hover">
                      <td className="max-w-72 px-5 py-3">
                        <Link href={`${VENUE_ROUTE_PREFIX}/${v.id}`} className="font-medium hover:underline">
                          {v.name}
                        </Link>
                      </td>
                      <td className="max-w-64 truncate px-3 py-3 text-fg-muted">{v.place ?? VENUE_COPY.none}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-fg-muted">
                        {v.capacity === null ? VENUE_COPY.none : formatNumber(v.capacity)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-fg-muted">{formatNumber(v.gigCount)}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-fg-muted">{dayText(v.lastPlayed)}</td>
                      <td className="px-5 py-3 whitespace-nowrap text-fg-muted">{dayText(v.nextGig)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {shown.map((v) => (
                <li key={v.id}>
                  <Link href={`${VENUE_ROUTE_PREFIX}/${v.id}`} className="flex flex-col gap-0.5 px-4 py-3 hover:bg-surface-hover">
                    <span className="font-medium">{v.name}</span>
                    <span className="text-xs text-fg-muted">
                      {[v.place, v.capacity === null ? null : VENUE_COPY.capacityLine(formatNumber(v.capacity)), VENUE_COPY.showsCount(v.gigCount)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      {form}
    </div>
  );
}
