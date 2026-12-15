'use client';

import { AlignLeft, Check, Film, Megaphone, Sparkles } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { SOCIAL_COPY, SOCIAL_POSTS_COPY } from '@config/copy';
import {
  SOCIAL_CREATE_ROUTE,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_ROUTE_PREFIX,
  SOCIAL_POST_VIEWS,
  SOCIAL_POSTS_PARAMS,
  type SocialPostViewId,
} from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { cn } from '@/lib/cn';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { approveBatchAction, approvePostAction } from '@/server/social/actions';
import type { PostRow } from '@/server/social/queries';
import { PlatformBadge, PostStatusChip } from './PlatformBadge';
import { postLabel, publishErrorText } from './text';

type Props = {
  bandId: string;
  readOnly: boolean;
  rows: PostRow[];
  total: number;
  counts: Record<SocialPostViewId, number>;
  view: SocialPostViewId;
  platform: string | null;
  batch: string | null;
  more: number;
  now: string; // ISO, from the server (so "due" is the same on both sides)
};

/** Social → Posts: the approval queue, what's coming up, what's posted, and what failed. */
export function PostsView({ bandId, readOnly, rows, total, counts, view, platform, batch, more, now }: Props) {
  const { setParams, pending } = useQueryParams();
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, startTransition] = useTransition();
  const anyPosts = Object.values(counts).some((n) => n > 0);

  function approve(postId: string) {
    setNotice(null);
    startTransition(async () => {
      const result = await approvePostAction(bandId, postId);
      setNotice(result.ok ? { tone: 'success', text: SOCIAL_POSTS_COPY.approved } : { tone: 'danger', text: result.error });
    });
  }

  function approveAll() {
    if (!batch) return;
    setNotice(null);
    startTransition(async () => {
      const result = await approveBatchAction(bandId, batch);
      setNotice(
        result.ok
          ? { tone: 'success', text: SOCIAL_POSTS_COPY.approvedBatch(result.approved, result.skipped) }
          : { tone: 'danger', text: result.error },
      );
    });
  }

  if (!anyPosts && !batch) {
    return (
      <EmptyState
        icon={Megaphone}
        title={SOCIAL_POSTS_COPY.emptyTitle}
        actions={
          !readOnly && (
            <Link href={SOCIAL_CREATE_ROUTE} className={buttonClasses('primary')}>
              <Sparkles size={ICON_SIZE.button} />
              {SOCIAL_POSTS_COPY.newPost}
            </Link>
          )
        }
      >
        {SOCIAL_POSTS_COPY.emptyBody}
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-5" aria-busy={pending || busy || undefined}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {!batch && (
          <div role="group" aria-label={SOCIAL_POSTS_COPY.viewsLabel} className="flex flex-wrap gap-2">
            {SOCIAL_POST_VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={v.id === view}
                onClick={() => setParams({ [SOCIAL_POSTS_PARAMS.view]: v.id }, [SOCIAL_POSTS_PARAMS.more])}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm',
                  'focus-visible:outline-2 focus-visible:outline-purple',
                  v.id === view ? 'border-purple bg-purple-soft text-fg' : 'border-line text-fg-muted hover:bg-surface-hover',
                  v.id === 'failed' && counts.failed > 0 && v.id !== view && 'border-danger/50 text-danger',
                )}
              >
                {v.label}
                <span className="tabular-nums text-fg-subtle">{counts[v.id]}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label={SOCIAL_POSTS_COPY.platformFilter}
            hideLabel
            value={platform ?? ''}
            onChange={(e) => setParams({ [SOCIAL_POSTS_PARAMS.platform]: e.target.value || null }, [SOCIAL_POSTS_PARAMS.more])}
            options={[{ value: '', label: SOCIAL_COPY.allPlatforms }, ...SOCIAL_PLATFORMS.map((p) => ({ value: p.id, label: p.label }))]}
          />
          {!readOnly && (
            <Link href={SOCIAL_CREATE_ROUTE} className={buttonClasses('primary')}>
              <Sparkles size={ICON_SIZE.button} />
              {SOCIAL_POSTS_COPY.newPost}
            </Link>
          )}
        </div>
      </div>

      {batch && (
        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">{SOCIAL_POSTS_COPY.batchTitle(total)}</h2>
            <p className="text-sm text-fg-muted">{SOCIAL_POSTS_COPY.batchBody}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!readOnly && (
              <Button onClick={approveAll} disabled={busy}>
                <Check size={ICON_SIZE.button} />
                {SOCIAL_POSTS_COPY.approveAll}
              </Button>
            )}
            <Button variant="ghost" onClick={() => setParams({ [SOCIAL_POSTS_PARAMS.batch]: null })}>
              {SOCIAL_POSTS_COPY.clearBatch}
            </Button>
          </div>
        </Card>
      )}

      {notice && (
        <Notice tone={notice.tone} className="text-sm">
          {notice.text}
        </Notice>
      )}

      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-fg-muted">{SOCIAL_POSTS_COPY.empty[view]}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <PostItem key={row.id} row={row} now={now} canApprove={!readOnly && row.status === 'draft' && row.problems.length === 0} onApprove={approve} busy={busy} />
          ))}
        </ul>
      )}

      {rows.length < total && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setParams({ [SOCIAL_POSTS_PARAMS.more]: String(more + 1) })} disabled={pending}>
            {SOCIAL_POSTS_COPY.showMore}
          </Button>
        </div>
      )}
    </div>
  );
}

function TimeLine({ row, now }: { row: PostRow; now: string }) {
  if (row.status === 'posted' && row.postedAt) {
    return <LocalDateTime iso={row.postedAt} format={(t) => `${SOCIAL_COPY.postedOn} ${t}`} />;
  }
  if (!row.scheduledFor) return <span>{SOCIAL_COPY.unplanned}</span>;
  if (row.status === 'scheduled' || row.status === 'publishing') {
    return <LocalDateTime iso={row.scheduledFor} format={(t) => `${SOCIAL_COPY.scheduledFor} ${t}`} />;
  }
  const due = row.status === 'approved' && row.scheduledFor <= now;
  return (
    <span className={cn(due && 'font-medium text-purple')}>
      <LocalDateTime iso={row.scheduledFor} format={(t) => `${SOCIAL_COPY.planned} ${t}`} />
      {due && ` · ${SOCIAL_COPY.dueNow}`}
    </span>
  );
}

function PostItem({
  row,
  now,
  canApprove,
  onApprove,
  busy,
}: {
  row: PostRow;
  now: string;
  canApprove: boolean;
  onApprove: (id: string) => void;
  busy: boolean;
}) {
  const href = `${SOCIAL_POST_ROUTE_PREFIX}/${row.id}`;
  const label = postLabel(row);
  const error = row.status === 'failed' || (row.status === 'publishing' && row.error) ? publishErrorText(row.error) : null;
  return (
    <li>
      <Card className="flex gap-4 p-4">
        <Link href={href} className="relative size-16 shrink-0 overflow-hidden rounded-control bg-surface-raised" tabIndex={-1} aria-hidden>
          {row.thumb?.kind === 'video' ? (
            <span className="flex size-full items-center justify-center text-fg-subtle">
              <Film size={ICON_SIZE.emptyState} />
            </span>
          ) : row.thumb?.viewUrl ? (
            <Image src={row.thumb.viewUrl} alt="" fill unoptimized sizes="64px" className="object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-fg-subtle">
              <AlignLeft size={ICON_SIZE.emptyState} />
            </span>
          )}
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <PlatformBadge platform={row.platform} />
            <PostStatusChip status={row.status} />
            {row.status === 'publishing' && row.error && <span className="text-xs text-fg-muted">{SOCIAL_COPY.retrying}</span>}
            {row.aiDrafted && row.status === 'draft' && <span className="text-xs text-fg-subtle">{SOCIAL_COPY.aiBadge}</span>}
            <span className="text-xs text-fg-muted">
              <TimeLine row={row} now={now} />
            </span>
          </div>
          <Link href={href} className="min-w-0 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-purple">
            <span className={cn('block truncate font-medium', !label && 'text-fg-subtle')}>{label || SOCIAL_COPY.noCaption}</span>
          </Link>
          {row.body && row.body.trim() !== label && <p className="line-clamp-2 text-sm whitespace-pre-line text-fg-muted">{row.body}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
            {row.mediaCount > 0 && <span>{SOCIAL_COPY.files(row.mediaCount)}</span>}
            {row.problems.length > 0 && <span className="text-danger">{SOCIAL_COPY.problemsBadge(row.problems.length)}</span>}
            {row.status === 'posted' && (
              <span>{row.engagement === null ? SOCIAL_COPY.noNumbers : SOCIAL_COPY.numbers(row.views, row.engagement)}</span>
            )}
            {row.status === 'posted' && row.externalUrl && (
              <a href={row.externalUrl} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-fg hover:underline">
                {SOCIAL_COPY.viewPost}
              </a>
            )}
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {canApprove && (
            <Button size="sm" variant="secondary" onClick={() => onApprove(row.id)} disabled={busy}>
              <Check size={ICON_SIZE.button} />
              {SOCIAL_POSTS_COPY.approve}
            </Button>
          )}
          <Link href={href} className={buttonClasses('ghost', 'sm')}>
            {SOCIAL_COPY.open}
          </Link>
        </div>
      </Card>
    </li>
  );
}
