'use client';

import { Archive, ArchiveRestore, ArrowLeft, Pencil, Sparkles, Trash2, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useOptimistic, useState, useTransition } from 'react';
import { CONTACT_TYPES } from '@config/contacts';
import { CAMPAIGN_COPY, OUTREACH_COPY } from '@config/copy';
import { CAMPAIGN_PARAMS, CAMPAIGN_VIEWS, DIRECT_ROUTE_PREFIX, OUTREACH_STAGES } from '@config/outreach';
import { ICON_SIZE } from '@config/ui_config';
import type { OutreachStage } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { KanbanBoard } from '@/components/ui/KanbanBoard';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Notice } from '@/components/ui/Notice';
import { StatTile } from '@/components/ui/StatTile';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { cn } from '@/lib/cn';
import { formatDay } from '@/lib/format';
import { followUpState, pipelineNumbers } from '@/lib/outreach/outreach';
import { deleteCampaignAction, setCampaignArchivedAction, setStageAction } from '@/server/outreach/actions';
import type { CampaignDetail, ThreadCard } from '@/server/outreach/queries';
import { AddContactsDialog } from './AddContactsDialog';
import { BatchDraftDialog } from './BatchDraftDialog';
import { CampaignDialog, type CampaignDialogTarget, type CampaignLinkOptions } from './CampaignDialog';
import { DraftEditor } from './DraftEditor';
import { OutreachSetupNotices } from './OutreachSetupNotices';
import { ThreadDialog } from './ThreadDialog';

type View = (typeof CAMPAIGN_VIEWS)[number];
const typeLabel = (id: string) => CONTACT_TYPES.find((t) => t.id === id)?.label ?? id;
const shortDay = (day: string) => formatDay(new Date(`${day}T00:00:00Z`));

/** One campaign: its pipeline board, or its drafts to review one by one. */
export function CampaignView({
  bandId,
  readOnly,
  campaign,
  view,
  openThread,
  today,
  links,
  emailOn,
  replyToSet,
}: {
  bandId: string;
  readOnly: boolean;
  campaign: CampaignDetail;
  view: View;
  openThread: string | null;
  today: string;
  links: CampaignLinkOptions;
  emailOn: boolean;
  replyToSet: boolean;
}) {
  const router = useRouter();
  const { setParams, pending: navigating } = useQueryParams();
  const [threads, moveOptimistic] = useOptimistic(campaign.threads, (state, move: { id: string; stage: OutreachStage }) =>
    state.map((t) => (t.id === move.id ? { ...t, stage: move.stage } : t)),
  );
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<CampaignDialogTarget>(null);
  const [adding, setAdding] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  const numbers = pipelineNumbers(campaign.counts);
  const waiting = threads.filter((t) => t.draft && t.draft.status !== 'scheduled');
  const closeEdit = useCallback(() => setEdit(null), []);
  const openConversation = (id: string | null) => setParams({ [CAMPAIGN_PARAMS.thread]: id });

  function move(id: string, stage: string) {
    setError(null);
    startTransition(async () => {
      moveOptimistic({ id, stage: stage as OutreachStage });
      const result = await setStageAction(bandId, id, stage as OutreachStage);
      if (!result.ok) setError(result.error);
    });
  }

  function archive() {
    startTransition(async () => {
      const result = await setCampaignArchivedAction(bandId, campaign.id, !campaign.archived);
      if (!result.ok) setError(result.error);
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteCampaignAction(bandId, campaign.id);
      if (result.ok) router.push(DIRECT_ROUTE_PREFIX);
      else setError(result.error);
    });
  }

  const link = campaign.releaseTitle
    ? OUTREACH_COPY.forRelease(campaign.releaseTitle)
    : campaign.gigLabel
      ? OUTREACH_COPY.forGig(campaign.gigLabel)
      : null;
  const dates = OUTREACH_COPY.dates(campaign.startDate && shortDay(campaign.startDate), campaign.endDate && shortDay(campaign.endDate));

  return (
    <div className="flex flex-col gap-6" aria-busy={navigating || pending || undefined}>
      <div className="flex flex-col gap-3">
        <Link href={DIRECT_ROUTE_PREFIX} className="inline-flex items-center gap-1.5 self-start text-sm text-fg-muted hover:text-fg">
          <ArrowLeft size={ICON_SIZE.button} />
          {CAMPAIGN_COPY.back}
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold italic tracking-tight">{campaign.name}</h2>
            {(link || dates) && <p className="text-sm text-fg-muted">{[link, dates].filter(Boolean).join(' · ')}</p>}
          </div>
          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEdit({ campaign })}>
                <Pencil size={ICON_SIZE.button} />
                {CAMPAIGN_COPY.edit}
              </Button>
              <Button variant="ghost" size="sm" onClick={archive} disabled={pending}>
                {campaign.archived ? <ArchiveRestore size={ICON_SIZE.button} /> : <Archive size={ICON_SIZE.button} />}
                {campaign.archived ? CAMPAIGN_COPY.unarchive : CAMPAIGN_COPY.archive}
              </Button>
              {confirmDelete ? (
                <Button variant="danger" size="sm" onClick={remove} onBlur={() => setConfirmDelete(false)} autoFocus disabled={pending} title={CAMPAIGN_COPY.removeHint}>
                  {CAMPAIGN_COPY.confirmRemove}
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} title={CAMPAIGN_COPY.removeHint}>
                  <Trash2 size={ICON_SIZE.button} />
                  {CAMPAIGN_COPY.remove}
                </Button>
              )}
            </div>
          )}
        </div>
        {campaign.brief ? (
          <p className="max-w-3xl text-sm whitespace-pre-line text-fg-muted">{campaign.brief}</p>
        ) : (
          !readOnly && <p className="text-sm text-fg-subtle">{CAMPAIGN_COPY.noBrief}</p>
        )}
      </div>

      {campaign.archived && <Notice tone="info">{CAMPAIGN_COPY.archivedNotice}</Notice>}
      {!readOnly && <OutreachSetupNotices emailOn={emailOn} replyToSet={replyToSet} />}
      {error && <Notice tone="danger">{error}</Notice>}

      {numbers.total > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label={CAMPAIGN_COPY.tiles.people} value={String(numbers.total)} />
          <StatTile label={CAMPAIGN_COPY.tiles.contacted} value={String(numbers.contacted)} />
          <StatTile label={CAMPAIGN_COPY.tiles.replyRate} value={numbers.replyRate === null ? '–' : `${numbers.replyRate}%`} />
          <StatTile label={CAMPAIGN_COPY.tiles.won} value={String(numbers.won)} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={CAMPAIGN_COPY.viewsLabel} className="flex gap-1 rounded-control border border-line p-1">
          {CAMPAIGN_VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setParams({ [CAMPAIGN_PARAMS.view]: v === CAMPAIGN_VIEWS[0] ? null : v })}
              className={cn(
                'cursor-pointer rounded-control px-3 py-1.5 text-sm transition-colors',
                view === v ? 'bg-purple-soft font-medium text-fg' : 'text-fg-muted hover:text-fg',
              )}
            >
              {CAMPAIGN_COPY.views[v]}
              {v === 'review' && waiting.length > 0 && <span className="ml-1.5 text-xs text-fg-subtle">{waiting.length}</span>}
            </button>
          ))}
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <UserPlus size={ICON_SIZE.button} />
              {CAMPAIGN_COPY.addContacts}
            </Button>
            {numbers.total > 0 && (
              <Button onClick={() => setDrafting(true)}>
                <Sparkles size={ICON_SIZE.button} />
                {CAMPAIGN_COPY.draftPitches}
              </Button>
            )}
          </div>
        )}
      </div>

      {threads.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title={CAMPAIGN_COPY.emptyTitle}
            actions={
              !readOnly && (
                <Button onClick={() => setAdding(true)}>
                  <UserPlus size={ICON_SIZE.button} />
                  {CAMPAIGN_COPY.addContacts}
                </Button>
              )
            }
          >
            <p>{CAMPAIGN_COPY.emptyBody}</p>
          </EmptyState>
        </Card>
      ) : view === 'review' ? (
        <ReviewList bandId={bandId} threads={waiting} readOnly={readOnly} emailOn={emailOn} onOpen={openConversation} />
      ) : (
        <KanbanBoard
          scroll
          label={CAMPAIGN_COPY.boardLabel}
          columns={OUTREACH_STAGES.map((s) => ({ id: s.id, label: s.label }))}
          items={threads}
          columnOf={(t) => t.stage}
          labelOf={(t) => t.contactName}
          moveLabel={CAMPAIGN_COPY.moveLabel}
          emptyText={CAMPAIGN_COPY.emptyColumn}
          onMove={move}
          readOnly={readOnly}
          renderCard={(t) => <ThreadCardView thread={t} today={today} onOpen={() => openConversation(t.id)} />}
        />
      )}

      <CampaignDialog bandId={bandId} target={edit} links={links} onClose={closeEdit} />
      {adding && <AddContactsDialog bandId={bandId} campaignId={campaign.id} onClose={() => setAdding(false)} />}
      {drafting && (
        <BatchDraftDialog
          bandId={bandId}
          threads={threads}
          onClose={() => setDrafting(false)}
          onReview={() => {
            setDrafting(false);
            setParams({ [CAMPAIGN_PARAMS.view]: 'review' });
          }}
        />
      )}
      <ThreadDialog bandId={bandId} threadId={openThread} readOnly={readOnly} emailOn={emailOn} onClose={() => openConversation(null)} />
    </div>
  );
}

function ThreadCardView({ thread: t, today, onOpen }: { thread: ThreadCard; today: string; onOpen: () => void }) {
  const due = followUpState(t.followUpOn, today);
  const followUp =
    t.followUpOn && due
      ? due === 'overdue' || due === 'today'
        ? CAMPAIGN_COPY.cardFollowUp[due]
        : CAMPAIGN_COPY.cardFollowUp[due](shortDay(t.followUpOn))
      : null;
  const draft = t.draft;
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <button
        type="button"
        draggable={false}
        onClick={onOpen}
        aria-label={CAMPAIGN_COPY.open(t.contactName)}
        className="cursor-pointer truncate text-left text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-purple"
      >
        {t.contactName}
      </button>
      <p className="truncate text-xs text-fg-muted">{[typeLabel(t.contactType), t.organization].filter(Boolean).join(' · ')}</p>
      {t.optedOut ? (
        <p className="text-xs text-fg-subtle">{CAMPAIGN_COPY.optedOut}</p>
      ) : (
        !t.email && <p className="text-xs text-fg-subtle">{CAMPAIGN_COPY.noEmail}</p>
      )}
      {t.sent > 0 && <p className="text-xs text-fg-subtle">{CAMPAIGN_COPY.cardSent(t.sent)}</p>}
      {draft?.status === 'failed' && <p className="text-xs font-medium text-danger">{CAMPAIGN_COPY.cardFailed}</p>}
      {draft?.status === 'scheduled' && draft.scheduledFor && (
        <p className="text-xs text-fg-muted">
          <LocalDateTime iso={draft.scheduledFor} format={CAMPAIGN_COPY.cardScheduled} />
        </p>
      )}
      {draft?.status === 'draft' && (
        <p className="text-xs font-medium text-purple">{draft.aiDrafted ? CAMPAIGN_COPY.cardAiDraft : CAMPAIGN_COPY.cardDraft}</p>
      )}
      {followUp && (
        <p className={cn('text-xs', due === 'overdue' || due === 'today' ? 'font-medium text-purple' : 'text-fg-subtle')}>{followUp}</p>
      )}
    </div>
  );
}

/** Drafts waiting for review, each with its editor: read, edit, send or schedule, next. */
function ReviewList({
  bandId,
  threads,
  readOnly,
  emailOn,
  onOpen,
}: {
  bandId: string;
  threads: ThreadCard[];
  readOnly: boolean;
  emailOn: boolean;
  onOpen: (id: string) => void;
}) {
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  if (threads.length === 0) {
    return (
      <Card>
        <p className="py-6 text-center text-sm text-fg-muted">{CAMPAIGN_COPY.reviewEmpty}</p>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">{CAMPAIGN_COPY.reviewIntro(threads.length)}</p>
      {threads.map((t) => (
        <Card key={t.id} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-semibold">{t.contactName}</h3>
              <p className="truncate text-xs text-fg-muted">
                {[typeLabel(t.contactType), t.organization, t.email ?? CAMPAIGN_COPY.noEmail].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onOpen(t.id)} aria-label={CAMPAIGN_COPY.open(t.contactName)}>
              {CAMPAIGN_COPY.openShort}
            </Button>
          </div>
          <DraftEditor
            key={`${t.draft?.id}-${t.draft?.status}`}
            bandId={bandId}
            threadId={t.id}
            contact={{ name: t.contactName, email: t.email, optedOut: t.optedOut }}
            draft={t.draft}
            defaultKind={t.sent > 0 ? 'follow_up' : 'pitch'}
            emailOn={emailOn}
            readOnly={readOnly}
            onChanged={refresh}
          />
        </Card>
      ))}
    </div>
  );
}
