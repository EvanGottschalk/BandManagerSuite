'use client';

import { Plus, SquareKanban } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useOptimistic, useState, useTransition } from 'react';
import { GIGS_COPY, GIG_COPY, PIPELINE_COPY } from '@config/copy';
import { GIG_ROUTE_PREFIX, GIG_STATUSES, GIGS_TABS, PIPELINE_DONE_LIMIT, SHOWS_PARAMS } from '@config/gigs';
import { ICON_SIZE } from '@config/ui_config';
import type { GigStatus } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { KanbanBoard } from '@/components/ui/KanbanBoard';
import { Notice } from '@/components/ui/Notice';
import { formatDay, formatMoney } from '@/lib/format';
import { dealInfo, isUpcoming, statusInfo } from '@/lib/gigs/gigs';
import { setGigStatusAction } from '@/server/gigs/actions';
import type { BookingContactOption, GigView, VenueOption } from '@/server/gigs/queries';
import { GigDialog, type GigDialogTarget } from './GigDialog';

const SHOWS_HREF = GIGS_TABS[0].href;

/** Gigs → Pipeline: a board by status. Moving a card saves the new status. */
export function PipelineView({
  bandId,
  readOnly,
  gigs,
  today,
  venues,
  contacts,
}: {
  bandId: string;
  readOnly: boolean;
  gigs: GigView[];
  today: string;
  venues: VenueOption[];
  contacts: BookingContactOption[];
}) {
  const [items, moveOptimistic] = useOptimistic(gigs, (state, move: { id: string; status: GigStatus }) =>
    state.map((g) => (g.id === move.id ? { ...g, status: move.status } : g)),
  );
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [dialog, setDialog] = useState<GigDialogTarget>(null);
  const close = useCallback(() => setDialog(null), []);

  function move(id: string, status: string) {
    setError(null);
    startTransition(async () => {
      moveOptimistic({ id, status: status as GigStatus });
      const result = await setGigStatusAction(bandId, id, status as GigStatus);
      if (!result.ok) setError(result.error);
    });
  }

  const dialogEl = <GigDialog bandId={bandId} target={dialog} venues={venues} contacts={contacts} onClose={close} />;

  if (gigs.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={SquareKanban}
          title={PIPELINE_COPY.emptyTitle}
          actions={
            !readOnly && (
              <Button onClick={() => setDialog({ gig: null })}>
                <Plus size={ICON_SIZE.button} />
                {GIGS_COPY.addGig}
              </Button>
            )
          }
        >
          <p>{PIPELINE_COPY.emptyBody}</p>
        </EmptyState>
        {dialogEl}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-fg-muted">{PIPELINE_COPY.intro}</p>
        {!readOnly && (
          <Button onClick={() => setDialog({ gig: null })}>
            <Plus size={ICON_SIZE.button} />
            {GIGS_COPY.addGig}
          </Button>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <KanbanBoard
        label={PIPELINE_COPY.boardLabel}
        columns={GIG_STATUSES.map((s) => ({
          id: s.id,
          label: s.label,
          note: s.open ? undefined : PIPELINE_COPY.doneNote(PIPELINE_DONE_LIMIT),
        }))}
        items={items}
        columnOf={(g) => g.status}
        labelOf={(g) => g.name}
        moveLabel={PIPELINE_COPY.moveLabel}
        emptyText={PIPELINE_COPY.emptyColumn}
        onMove={move}
        readOnly={readOnly}
        renderCard={(g) => <PipelineCard gig={g} today={today} />}
      />
      <Link href={`${SHOWS_HREF}?${SHOWS_PARAMS.when}=past`} className="self-start text-sm text-fg-muted hover:text-fg">
        {PIPELINE_COPY.seeAllPast}
      </Link>
      {dialogEl}
    </div>
  );
}

function PipelineCard({ gig, today }: { gig: GigView; today: string }) {
  const deal = dealInfo(gig.dealType);
  const terms =
    gig.dealType === 'guarantee' && gig.fee !== null
      ? formatMoney(gig.fee, gig.currency)
      : deal.percent && gig.dealPercent !== null
        ? GIG_COPY.dealSummary.split(deal.label, gig.dealPercent)
        : deal.label;
  const stale = !isUpcoming(gig.date, today) && statusInfo(gig.status).open;
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Link
        href={`${GIG_ROUTE_PREFIX}/${gig.id}`}
        draggable={false}
        className="truncate text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-purple"
      >
        {gig.name}
      </Link>
      <p className="text-xs text-fg-muted">{formatDay(new Date(`${gig.date}T00:00:00Z`))}</p>
      {(gig.title ? gig.venueName : gig.city) && (
        <p className="truncate text-xs text-fg-subtle">{[gig.title ? gig.venueName : null, gig.city].filter(Boolean).join(' · ')}</p>
      )}
      <p className="truncate text-xs text-fg-subtle">{terms}</p>
      {stale && <p className="text-xs font-medium text-purple">{GIGS_COPY.staleBadge}</p>}
    </div>
  );
}
