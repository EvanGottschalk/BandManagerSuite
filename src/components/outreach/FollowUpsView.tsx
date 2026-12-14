'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { FOLLOW_UPS_COPY as COPY } from '@config/copy';
import { CAMPAIGN_PARAMS, CAMPAIGN_ROUTE_PREFIX } from '@config/outreach';
import { buttonClasses, Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Notice } from '@/components/ui/Notice';
import { cn } from '@/lib/cn';
import { formatDay } from '@/lib/format';
import { followUpState } from '@/lib/outreach/outreach';
import { cancelScheduleAction } from '@/server/outreach/actions';
import type { FollowUpRow, QueuedRow } from '@/server/outreach/queries';
import { sendErrorText } from './DraftEditor';
import { OutreachSetupNotices } from './OutreachSetupNotices';
import { StageChip } from './StageChip';

const threadHref = (campaignId: string, threadId: string) => `${CAMPAIGN_ROUTE_PREFIX}/${campaignId}?${CAMPAIGN_PARAMS.thread}=${threadId}`;

/** Direct Promotion → Follow-ups: who's due a nudge, what's scheduled, and what didn't send. */
export function FollowUpsView({
  bandId,
  readOnly,
  today,
  due,
  scheduled,
  failed,
  emailOn,
  replyToSet,
}: {
  bandId: string;
  readOnly: boolean;
  today: string;
  due: FollowUpRow[];
  scheduled: QueuedRow[];
  failed: QueuedRow[];
  emailOn: boolean;
  replyToSet: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-6">
      {!readOnly && <OutreachSetupNotices emailOn={emailOn} replyToSet={replyToSet} />}
      {error && <Notice tone="danger">{error}</Notice>}

      {failed.length > 0 && (
        <Section title={COPY.failedHeading}>
          {failed.map((m) => (
            <Row
              key={m.messageId}
              title={m.contactName}
              detail={[m.campaignName, m.subject].join(' · ')}
              note={<span className="text-danger">{sendErrorText(m.error)}</span>}
              action={
                <Link href={threadHref(m.campaignId, m.threadId)} className={buttonClasses('secondary', 'sm')}>
                  {COPY.retry}
                </Link>
              }
            />
          ))}
        </Section>
      )}

      <Section title={COPY.dueHeading} empty={due.length === 0 ? COPY.dueEmpty : null}>
        {due.map((t) => {
          const state = followUpState(t.followUpOn, today) ?? 'later';
          return (
            <Row
              key={t.threadId}
              title={t.contactName}
              detail={[t.organization, t.campaignName].filter(Boolean).join(' · ')}
              note={
                <span className="flex flex-wrap items-center gap-2">
                  <span className={cn(state === 'overdue' || state === 'today' ? 'font-medium text-purple' : 'text-fg-muted')}>
                    {`${COPY.states[state]} · ${formatDay(new Date(`${t.followUpOn}T00:00:00Z`))}`}
                  </span>
                  {t.lastSentAt && <LocalDateTime iso={t.lastSentAt} format={COPY.lastSent} />}
                  {t.hasDraft && <span className="text-purple">{COPY.hasDraft}</span>}
                </span>
              }
              chip={<StageChip stage={t.stage} />}
              action={
                <Link href={threadHref(t.campaignId, t.threadId)} className={buttonClasses('secondary', 'sm')}>
                  {COPY.open}
                </Link>
              }
            />
          );
        })}
      </Section>

      <Section title={COPY.scheduledHeading} empty={scheduled.length === 0 ? COPY.scheduledEmpty : null} note={scheduled.length ? COPY.jobsNote : undefined}>
        {scheduled.map((m) => (
          <Row
            key={m.messageId}
            title={m.contactName}
            detail={[m.campaignName, m.subject].join(' · ')}
            note={m.scheduledFor ? <LocalDateTime iso={m.scheduledFor} format={COPY.sendsAt} /> : null}
            action={
              <div className="flex gap-2">
                <Link href={threadHref(m.campaignId, m.threadId)} className={buttonClasses('ghost', 'sm')}>
                  {COPY.open}
                </Link>
                {!readOnly && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const r = await cancelScheduleAction(bandId, m.messageId);
                        setError(r.ok ? null : r.error);
                      })
                    }
                  >
                    {COPY.cancel}
                  </Button>
                )}
              </div>
            }
          />
        ))}
      </Section>
    </div>
  );
}

function Section({ title, empty, note, children }: { title: string; empty?: string | null; note?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold italic tracking-tight">{title}</h2>
        {note && <p className="text-xs text-fg-subtle">{note}</p>}
      </div>
      <Card className="p-0">
        {empty ? <p className="px-5 py-6 text-sm text-fg-muted">{empty}</p> : <ul className="divide-y divide-line">{children}</ul>}
      </Card>
    </section>
  );
}

function Row({
  title,
  detail,
  note,
  chip,
  action,
}: {
  title: string;
  detail: string;
  note?: React.ReactNode;
  chip?: React.ReactNode;
  action: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {title}
          {chip}
        </p>
        <p className="truncate text-xs text-fg-muted">{detail}</p>
        {note && <div className="mt-1 text-xs text-fg-muted">{note}</div>}
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}
