'use client';

import { Archive, CalendarDays, Disc3, Megaphone, Plus } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { CAMPAIGN_COPY, OUTREACH_COPY } from '@config/copy';
import { CAMPAIGN_ROUTE_PREFIX, CAMPAIGNS_PARAMS, DIRECT_CONTACTS_ROUTE, OUTREACH_STAGES } from '@config/outreach';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { cn } from '@/lib/cn';
import { formatDay } from '@/lib/format';
import { pipelineNumbers } from '@/lib/outreach/outreach';
import type { CampaignSummary } from '@/server/outreach/queries';
import { CampaignDialog, type CampaignDialogTarget, type CampaignLinkOptions } from './CampaignDialog';
import { OutreachSetupNotices } from './OutreachSetupNotices';

const GOAL_ICON = { release: Disc3, gig: CalendarDays, general: Megaphone } as const;
const shortDay = (day: string | null) => (day ? formatDay(new Date(`${day}T00:00:00Z`)) : null);

/** Direct Promotion → Campaigns: one card per campaign with its pipeline at a glance. */
export function CampaignsView({
  bandId,
  readOnly,
  campaigns,
  archived,
  archivedCount,
  contactsCount,
  links,
  newCampaign,
  emailOn,
  replyToSet,
}: {
  bandId: string;
  readOnly: boolean;
  campaigns: CampaignSummary[];
  archived: boolean;
  archivedCount: number;
  contactsCount: number;
  links: CampaignLinkOptions;
  newCampaign: CampaignDialogTarget; // Opened from ?new= (a release or gig page)
  emailOn: boolean;
  replyToSet: boolean;
}) {
  const [dialog, setDialog] = useState<CampaignDialogTarget>(readOnly ? null : newCampaign);
  const { setParams, pending } = useQueryParams();
  const close = useCallback(() => {
    setDialog(null);
    if (newCampaign) setParams({ [CAMPAIGNS_PARAMS.new]: null });
  }, [newCampaign, setParams]);

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2">
        {(archived || archivedCount > 0) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setParams({ [CAMPAIGNS_PARAMS.archived]: archived ? null : '1' })}
            disabled={pending}
          >
            <Archive size={ICON_SIZE.button} />
            {archived ? OUTREACH_COPY.showActive : OUTREACH_COPY.showArchived(archivedCount)}
          </Button>
        )}
      </div>
      {!readOnly && (
        <Button onClick={() => setDialog({ campaign: null })}>
          <Plus size={ICON_SIZE.button} />
          {OUTREACH_COPY.newCampaign}
        </Button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6" aria-busy={pending || undefined}>
      {!readOnly && <OutreachSetupNotices emailOn={emailOn} replyToSet={replyToSet} />}
      {toolbar}
      {campaigns.length === 0 ? (
        <Card>
          {archived ? (
            <p className="py-6 text-center text-sm text-fg-muted">{OUTREACH_COPY.emptyArchived}</p>
          ) : (
            <EmptyState
              icon={Megaphone}
              title={OUTREACH_COPY.emptyTitle}
              actions={
                !readOnly && (
                  <>
                    <Button onClick={() => setDialog({ campaign: null })}>
                      <Plus size={ICON_SIZE.button} />
                      {OUTREACH_COPY.newCampaign}
                    </Button>
                    {contactsCount === 0 && (
                      <Link href={DIRECT_CONTACTS_ROUTE} className={buttonClasses('secondary')}>
                        {OUTREACH_COPY.goContacts}
                      </Link>
                    )}
                  </>
                )
              }
            >
              <p>{OUTREACH_COPY.emptyBody}</p>
              {contactsCount === 0 && <p className="mt-2">{OUTREACH_COPY.contactsNeeded}</p>}
            </EmptyState>
          )}
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {campaigns.map((c) => (
            <li key={c.id}>
              <CampaignCard campaign={c} />
            </li>
          ))}
        </ul>
      )}
      <CampaignDialog bandId={bandId} target={dialog} links={links} onClose={close} />
    </div>
  );
}

function CampaignCard({ campaign: c }: { campaign: CampaignSummary }) {
  const Icon = GOAL_ICON[c.goal];
  const numbers = pipelineNumbers(c.counts);
  const dates = OUTREACH_COPY.dates(shortDay(c.startDate), shortDay(c.endDate));
  const link = c.releaseTitle ? OUTREACH_COPY.forRelease(c.releaseTitle) : c.gigLabel ? OUTREACH_COPY.forGig(c.gigLabel) : null;
  return (
    <Link
      href={`${CAMPAIGN_ROUTE_PREFIX}/${c.id}`}
      className="flex h-full flex-col gap-4 rounded-card border border-line bg-surface p-5 transition-colors hover:border-purple"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-purple-soft text-purple">
          <Icon size={ICON_SIZE.nav} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold italic tracking-tight">{c.name}</h2>
          <p className="truncate text-xs text-fg-muted">{[link, dates].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {numbers.total === 0 ? (
        <p className="text-sm text-fg-subtle">{CAMPAIGN_COPY.emptyTitle}</p>
      ) : (
        <>
          <StageBar counts={c.counts} total={numbers.total} />
          <p className="text-sm text-fg-muted">
            {[
              OUTREACH_COPY.people(numbers.total),
              ...OUTREACH_STAGES.filter((s) => c.counts[s.id] > 0).map((s) => OUTREACH_COPY.stageCount(c.counts[s.id], s.label)),
              numbers.replyRate !== null ? OUTREACH_COPY.replyRate(numbers.replyRate) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </>
      )}
      {(c.drafts > 0 || c.due > 0 || c.scheduled > 0) && (
        <div className="mt-auto flex flex-wrap gap-2 text-xs">
          {c.due > 0 && <span className="rounded-full bg-purple-soft px-2.5 py-1 font-medium">{OUTREACH_COPY.due(c.due)}</span>}
          {c.drafts > 0 && <span className="rounded-full border border-line px-2.5 py-1">{OUTREACH_COPY.drafts(c.drafts)}</span>}
          {c.scheduled > 0 && <span className="rounded-full border border-line px-2.5 py-1">{OUTREACH_COPY.scheduled(c.scheduled)}</span>}
        </div>
      )}
    </Link>
  );
}

// Share of people at each stage, left to right in pipeline order. Decorative: the text under it
// gives the same numbers.
const STAGE_BAR: Record<(typeof OUTREACH_STAGES)[number]['tone'], string> = {
  muted: 'bg-line',
  outline: 'bg-purple/50',
  accent: 'bg-purple',
  positive: 'bg-green',
  negative: 'bg-fg-subtle',
};

function StageBar({ counts, total }: { counts: CampaignSummary['counts']; total: number }) {
  return (
    <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
      {OUTREACH_STAGES.filter((s) => counts[s.id] > 0).map((s) => (
        <span key={s.id} className={cn('h-full rounded-full', STAGE_BAR[s.tone])} style={{ width: `${(counts[s.id] / total) * 100}%` }} />
      ))}
    </div>
  );
}
