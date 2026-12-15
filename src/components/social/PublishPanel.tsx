'use client';

import { CalendarClock, Check, ClipboardCopy, Download, ExternalLink, RotateCw, Send } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { SOCIAL_COPY, SOCIAL_ERROR_COPY, SOCIAL_PUBLISH_COPY } from '@config/copy';
import { SOCIAL_CONNECTIONS_ROUTE } from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { useHydrated } from '@/lib/client/useHydrated';
import { platformInfo } from '@/lib/social/posts';
import { localInputValue } from '@/lib/social/schedule';
import {
  markPostedAction,
  planPostAction,
  postNowAction,
  schedulePostAction,
  unschedulePostAction,
} from '@/server/social/actions';
import type { MediaView, PostDetail } from '@/server/social/queries';
import { problemText, publishErrorText } from './text';

type Props = {
  bandId: string;
  post: PostDetail;
  readOnly: boolean;
  problems: number; // Checks failing in the (possibly unsaved) form
  publicUrl: boolean;
  beforeAction: () => Promise<boolean>; // Saves unsaved edits first
  caption: string;
  media: MediaView[];
};

type Msg = { tone: 'success' | 'danger' | 'info'; text: string } | null;

/** The side panel on a post: schedule it, post it now, or post it yourself. */
export function PublishPanel({ bandId, post, readOnly, problems, publicUrl, beforeAction, caption, media }: Props) {
  const hydrated = useHydrated();
  const [whenEdit, setWhenEdit] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, startTransition] = useTransition();
  const info = platformInfo(post.platform);
  const when = whenEdit ?? (hydrated && post.scheduledFor ? localInputValue(new Date(post.scheduledFor)) : '');
  const canAuto = post.connected && post.publishProblems.length === 0;
  const ready = problems === 0;

  function run(task: () => Promise<Msg>) {
    setMsg(null);
    startTransition(async () => {
      if (!(await beforeAction())) return;
      setMsg(await task());
      setWhenEdit(null);
    });
  }

  const at = () => (when ? new Date(when).toISOString() : null);
  const result = (r: { ok: true } | { ok: false; error: string }, ok: string): Msg =>
    r.ok ? { tone: 'success', text: ok } : { tone: 'danger', text: r.error };

  const schedule = () =>
    run(async () => {
      const iso = at();
      return iso ? result(await schedulePostAction(bandId, post.id, iso), SOCIAL_PUBLISH_COPY.scheduled) : { tone: 'danger', text: SOCIAL_ERROR_COPY.past };
    });
  const plan = (clear = false) =>
    run(async () => result(await planPostAction(bandId, post.id, clear ? null : at()), SOCIAL_PUBLISH_COPY.planned));
  const unschedule = () => run(async () => result(await unschedulePostAction(bandId, post.id), SOCIAL_PUBLISH_COPY.unscheduled));
  const postNow = () =>
    run(async () => {
      const r = await postNowAction(bandId, post.id);
      if (!r.ok) return { tone: 'danger', text: r.error };
      return r.result === 'posted' ? { tone: 'success', text: SOCIAL_PUBLISH_COPY.postedNow } : { tone: 'info', text: SOCIAL_PUBLISH_COPY.pendingNow };
    });
  const markPosted = () => run(async () => result(await markPostedAction(bandId, post.id, url), SOCIAL_PUBLISH_COPY.markedPosted));

  async function copyCaption() {
    const text = [post.title && info.title !== 'none' ? post.title : null, caption].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setMsg({ tone: 'success', text: SOCIAL_PUBLISH_COPY.captionCopied });
    } catch {
      setMsg({ tone: 'danger', text: SOCIAL_ERROR_COPY.generic });
    }
  }

  if (post.status === 'posted') {
    return (
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold italic tracking-tight">{SOCIAL_PUBLISH_COPY.postedHeading}</h2>
        {post.postedAt && (
          <p className="text-sm text-fg-muted">
            <LocalDateTime iso={post.postedAt} />
            {post.postedVia && ` · ${SOCIAL_PUBLISH_COPY.postedVia[post.postedVia]}`}
          </p>
        )}
        {post.externalUrl && (
          <a href={post.externalUrl} target="_blank" rel="noreferrer" className={buttonClasses('secondary', 'sm', 'self-start')}>
            <ExternalLink size={ICON_SIZE.button} />
            {SOCIAL_COPY.openPlatform(info.label)}
          </a>
        )}
        <p className="text-xs text-fg-subtle">{SOCIAL_PUBLISH_COPY.readOnlyPosted}</p>
      </Card>
    );
  }

  const scheduled = post.status === 'scheduled';
  const publishing = post.status === 'publishing';
  const failed = post.status === 'failed';

  return (
    <div className="flex flex-col gap-5" aria-busy={pending || undefined}>
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold italic tracking-tight">{SOCIAL_PUBLISH_COPY.heading}</h2>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

        {failed && (
          <Notice tone="danger">
            <span className="block font-medium">{SOCIAL_PUBLISH_COPY.failedHeading}</span>
            {publishErrorText(post.error)}
          </Notice>
        )}

        {publishing ? (
          <>
            <p className="text-sm text-fg-muted">{SOCIAL_PUBLISH_COPY.publishingNote}</p>
            {post.error && <p className="text-xs text-fg-muted">{publishErrorText(post.error)}</p>}
            {!readOnly && (
              <Button variant="secondary" onClick={postNow} disabled={pending} className="self-start">
                <RotateCw size={ICON_SIZE.button} />
                {SOCIAL_PUBLISH_COPY.checkAgain}
              </Button>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-fg-muted">
              {post.connected ? SOCIAL_PUBLISH_COPY.connectedHint(info.label) : SOCIAL_PUBLISH_COPY.notConnectedHint(info.label)}
              {!post.connected && !readOnly && (
                <>
                  {' '}
                  <Link href={SOCIAL_CONNECTIONS_ROUTE} className="text-fg underline underline-offset-4">
                    {SOCIAL_PUBLISH_COPY.connect}
                  </Link>
                </>
              )}
            </p>
            {post.publishProblems.map((p) => (
              <Notice key={p.code} tone="info">
                {problemText(p)}
              </Notice>
            ))}
            {post.connected && !publicUrl && media.length > 0 && <Notice tone="info">{SOCIAL_ERROR_COPY.mediaNotPublic}</Notice>}

            {post.scheduledFor && (
              <p className="flex items-center gap-1.5 text-sm">
                <CalendarClock size={ICON_SIZE.button} className="text-fg-subtle" />
                <span>
                  {scheduled ? SOCIAL_PUBLISH_COPY.scheduledAt : SOCIAL_PUBLISH_COPY.plannedAt}{' '}
                  <LocalDateTime iso={post.scheduledFor} />
                </span>
              </p>
            )}

            {!readOnly && (
              <div className="flex flex-col gap-3">
                <TextField
                  label={SOCIAL_PUBLISH_COPY.when}
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhenEdit(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  {canAuto && !scheduled && (
                    <Button onClick={schedule} disabled={pending || !ready || !when}>
                      <CalendarClock size={ICON_SIZE.button} />
                      {SOCIAL_PUBLISH_COPY.schedule}
                    </Button>
                  )}
                  {scheduled && whenEdit !== null && (
                    <Button onClick={schedule} disabled={pending || !ready || !when}>
                      <CalendarClock size={ICON_SIZE.button} />
                      {SOCIAL_PUBLISH_COPY.schedule}
                    </Button>
                  )}
                  {!scheduled && (
                    <Button variant={canAuto ? 'secondary' : 'primary'} onClick={() => plan()} disabled={pending || !when}>
                      {SOCIAL_PUBLISH_COPY.plan}
                    </Button>
                  )}
                  {!scheduled && post.scheduledFor && (
                    <Button variant="ghost" onClick={() => plan(true)} disabled={pending}>
                      {SOCIAL_PUBLISH_COPY.clearPlan}
                    </Button>
                  )}
                  {scheduled && (
                    <Button variant="ghost" onClick={unschedule} disabled={pending}>
                      {SOCIAL_PUBLISH_COPY.unschedule}
                    </Button>
                  )}
                </div>
                {canAuto && (
                  <Button variant="secondary" onClick={postNow} disabled={pending || !ready} className="self-start">
                    {failed ? <RotateCw size={ICON_SIZE.button} /> : <Send size={ICON_SIZE.button} />}
                    {pending ? SOCIAL_PUBLISH_COPY.posting : failed ? SOCIAL_PUBLISH_COPY.tryAgain : SOCIAL_PUBLISH_COPY.postNow}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </Card>

      {!publishing && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold italic tracking-tight">{SOCIAL_PUBLISH_COPY.manualHeading}</h2>
          <p className="text-sm text-fg-muted">{SOCIAL_PUBLISH_COPY.manualHint}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={copyCaption}>
              <ClipboardCopy size={ICON_SIZE.button} />
              {SOCIAL_PUBLISH_COPY.copyCaption}
            </Button>
            <a href={info.homeUrl} target="_blank" rel="noreferrer" className={buttonClasses('secondary', 'sm')}>
              <ExternalLink size={ICON_SIZE.button} />
              {info.label}
            </a>
          </div>
          {media.some((m) => m.downloadUrl) && (
            <ul className="flex flex-col gap-1">
              {media.map(
                (m) =>
                  m.downloadUrl && (
                    <li key={m.id}>
                      <a href={m.downloadUrl} className="inline-flex max-w-full items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
                        <Download size={ICON_SIZE.button} className="shrink-0" />
                        <span className="truncate">{SOCIAL_PUBLISH_COPY.download(m.fileName)}</span>
                      </a>
                    </li>
                  ),
              )}
            </ul>
          )}
          {!readOnly && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <TextField
                label={SOCIAL_PUBLISH_COPY.postUrl}
                type="url"
                placeholder={SOCIAL_PUBLISH_COPY.postUrlPlaceholder}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <Button variant="secondary" onClick={markPosted} disabled={pending} className="self-start">
                <Check size={ICON_SIZE.button} />
                {SOCIAL_PUBLISH_COPY.markPosted}
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
