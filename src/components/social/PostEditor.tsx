'use client';

import { ArrowDown, ArrowUp, Check, Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { SOCIAL_COPY, SOCIAL_EDITOR_COPY, SOCIAL_POSTS_COPY } from '@config/copy';
import { SOCIAL_FORMATS, SOCIAL_PLATFORMS, SOCIAL_POST_ROUTE_PREFIX, SOCIAL_ROUTE_PREFIX } from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { cn } from '@/lib/cn';
import { charCount, checkPost, countHashtags, isEditable, platformInfo, postFormat, usesTitle } from '@/lib/social/posts';
import { approvePostAction, copyPostAction, deletePostAction, savePostAction } from '@/server/social/actions';
import type { LinkOptions, MediaView, PostDetail } from '@/server/social/queries';
import { MediaPicker, MediaThumb } from './MediaPicker';
import { PlatformBadge, PostStatusChip } from './PlatformBadge';
import { MetricsPanel } from './MetricsPanel';
import { PublishPanel } from './PublishPanel';
import { problemText } from './text';

type Props = {
  bandId: string;
  post: PostDetail;
  readOnly: boolean;
  mediaOptions: MediaView[];
  links: LinkOptions;
  storageReady: boolean;
  publicUrl: boolean;
};

type Fields = { platform: string; title: string; body: string; mediaIds: string[]; about: string };

const aboutValue = (p: { releaseId: string | null; gigId: string | null }) =>
  p.releaseId ? `release:${p.releaseId}` : p.gigId ? `gig:${p.gigId}` : '';

function fieldsOf(post: PostDetail): Fields {
  return { platform: post.platform, title: post.title ?? '', body: post.body, mediaIds: post.media.map((m) => m.id), about: aboutValue(post) };
}

/** One post: edit it, check it against the platform, then publish (or post it yourself). */
export function PostEditor({ bandId, post, readOnly, mediaOptions, links, storageReady, publicUrl }: Props) {
  const router = useRouter();
  const editable = !readOnly && isEditable(post.status);
  const [fields, setFields] = useState<Fields>(() => fieldsOf(post));
  const [savedFrom, setSavedFrom] = useState(post); // Reset the form when the server sends a newer post
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  if (savedFrom !== post) {
    setSavedFrom(post);
    setFields(fieldsOf(post));
  }

  const known = new Map([...post.media, ...mediaOptions].map((m) => [m.id, m]));
  const media = fields.mediaIds.flatMap((id) => (known.has(id) ? [known.get(id)!] : []));
  const info = platformInfo(fields.platform);
  const format = postFormat(media);
  const problems = checkPost({ platform: fields.platform, title: fields.title || null, body: fields.body, media });
  const dirty = JSON.stringify(fields) !== JSON.stringify(fieldsOf(post));
  const showTitle = usesTitle(fields.platform, format) || Boolean(fields.title);

  const set = (patch: Partial<Fields>) => {
    setNotice(null);
    setFields((f) => ({ ...f, ...patch }));
  };

  function input() {
    const [kind, id] = fields.about.split(':');
    return {
      platform: fields.platform,
      title: fields.title,
      body: fields.body,
      mediaIds: fields.mediaIds,
      releaseId: kind === 'release' ? id! : null,
      gigId: kind === 'gig' ? id! : null,
    };
  }

  /** Saves if needed. Resolves false (with a notice) when saving failed. */
  async function saveNow(): Promise<boolean> {
    if (!dirty) return true;
    const result = await savePostAction(bandId, post.id, input());
    if (!result.ok) {
      setNotice({ tone: 'danger', text: result.error });
      return false;
    }
    const downgraded =
      (post.status === 'approved' || post.status === 'scheduled') && result.status === 'draft'
        ? SOCIAL_EDITOR_COPY.backToReview
        : post.status === 'scheduled' && result.status === 'approved'
          ? SOCIAL_EDITOR_COPY.unscheduledAfterSave
          : null;
    setNotice(downgraded ? { tone: 'info', text: downgraded } : { tone: 'success', text: SOCIAL_EDITOR_COPY.saved });
    return true;
  }

  function save() {
    startTransition(async () => {
      await saveNow();
    });
  }

  function approve() {
    startTransition(async () => {
      if (!(await saveNow())) return;
      const result = await approvePostAction(bandId, post.id);
      setNotice(result.ok ? { tone: 'success', text: SOCIAL_POSTS_COPY.approved } : { tone: 'danger', text: result.error });
    });
  }

  function copyTo(platform: string) {
    if (!platform) return;
    startTransition(async () => {
      if (!(await saveNow())) return;
      const result = await copyPostAction(bandId, post.id, platform);
      if (result.ok) router.push(`${SOCIAL_POST_ROUTE_PREFIX}/${result.id}`);
      else setNotice({ tone: 'danger', text: result.error });
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deletePostAction(bandId, post.id);
      if (result.ok) router.push(SOCIAL_ROUTE_PREFIX);
      else setNotice({ tone: 'danger', text: result.error });
    });
  }

  function move(index: number, by: number) {
    const ids = [...fields.mediaIds];
    const [item] = ids.splice(index, 1);
    ids.splice(index + by, 0, item!);
    set({ mediaIds: ids });
  }

  const aboutOptions = [
    { value: '', label: SOCIAL_EDITOR_COPY.none },
    ...links.releases.map((r) => ({ value: `release:${r.id}`, label: `${SOCIAL_EDITOR_COPY.release}: ${r.label}` })),
    ...links.gigs.map((g) => ({ value: `gig:${g.id}`, label: `${SOCIAL_EDITOR_COPY.gig}: ${g.label} (${g.date})` })),
  ];
  if (post.release && !aboutOptions.some((o) => o.value === `release:${post.release!.id}`)) {
    aboutOptions.push({ value: `release:${post.release.id}`, label: `${SOCIAL_EDITOR_COPY.release}: ${post.release.title}` });
  }
  if (post.gig && !aboutOptions.some((o) => o.value === `gig:${post.gig!.id}`)) {
    aboutOptions.push({ value: `gig:${post.gig.id}`, label: `${SOCIAL_EDITOR_COPY.gig}: ${post.gig.label} (${post.gig.date})` });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]" aria-busy={pending || undefined}>
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <PlatformBadge platform={fields.platform} />
          <PostStatusChip status={post.status} />
          {post.aiDrafted && <span className="text-xs text-fg-subtle">{SOCIAL_COPY.aiBadge}</span>}
        </div>

        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        {readOnly && <Notice tone="info">{SOCIAL_EDITOR_COPY.readOnly}</Notice>}

        <Card className="flex flex-col gap-5">
          <SelectField
            label={SOCIAL_EDITOR_COPY.platform}
            value={fields.platform}
            disabled={!editable || post.status === 'scheduled'}
            onChange={(e) => set({ platform: e.target.value })}
            options={SOCIAL_PLATFORMS.map((p) => ({ value: p.id, label: p.label }))}
          />
          {showTitle && (
            <TextField
              label={SOCIAL_EDITOR_COPY.title}
              value={fields.title}
              maxLength={info.titleMax ?? undefined}
              disabled={!editable}
              hint={info.title === 'none' ? undefined : SOCIAL_EDITOR_COPY.titleHint[info.title]}
              onChange={(e) => set({ title: e.target.value })}
            />
          )}
          <TextArea
            label={SOCIAL_EDITOR_COPY.caption}
            value={fields.body}
            rows={10}
            disabled={!editable}
            onChange={(e) => set({ body: e.target.value })}
            footer={
              <span className="flex flex-wrap justify-end gap-x-4 text-xs tabular-nums text-fg-muted">
                <span className={cn(countHashtags(fields.body) > info.hashtagsMax && 'text-danger')}>
                  {SOCIAL_EDITOR_COPY.hashtagCount(countHashtags(fields.body), info.hashtagsMax)}
                </span>
                <span className={cn(charCount(fields.body) > info.captionMax && 'text-danger')}>
                  {SOCIAL_EDITOR_COPY.captionCount(charCount(fields.body), info.captionMax)}
                </span>
              </span>
            }
          />

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium">{SOCIAL_EDITOR_COPY.media}</h2>
              {editable && (
                <MediaPicker
                  bandId={bandId}
                  options={mediaOptions}
                  selected={fields.mediaIds}
                  storageReady={storageReady}
                  onAdd={(ids) => set({ mediaIds: [...fields.mediaIds, ...ids] })}
                />
              )}
            </div>
            {post.missingMedia > 0 && <Notice tone="info">{SOCIAL_EDITOR_COPY.missingMedia(post.missingMedia)}</Notice>}
            {media.length === 0 ? (
              <p className="text-sm text-fg-muted">{SOCIAL_EDITOR_COPY.noMedia}</p>
            ) : (
              <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {media.map((m, i) => (
                  <li key={m.id} className="flex flex-col gap-1.5">
                    <MediaThumb media={m} className="aspect-square w-full rounded-control" />
                    <span className="truncate text-xs text-fg-muted" title={m.fileName}>
                      {m.fileName}
                    </span>
                    {editable && (
                      <span className="flex gap-1">
                        <Button size="sm" variant="ghost" className="px-2" aria-label={SOCIAL_EDITOR_COPY.moveUp(m.fileName)} disabled={i === 0} onClick={() => move(i, -1)}>
                          <ArrowUp size={ICON_SIZE.button} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="px-2"
                          aria-label={SOCIAL_EDITOR_COPY.moveDown(m.fileName)}
                          disabled={i === media.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          <ArrowDown size={ICON_SIZE.button} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="px-2"
                          aria-label={SOCIAL_EDITOR_COPY.removeMedia(m.fileName)}
                          onClick={() => set({ mediaIds: fields.mediaIds.filter((id) => id !== m.id) })}
                        >
                          <X size={ICON_SIZE.button} />
                        </Button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {post.mediaNote && (
              <p className="rounded-control bg-surface-raised px-3 py-2 text-sm text-fg-muted">
                <span className="font-medium text-fg">{SOCIAL_EDITOR_COPY.mediaIdea}</span>
                {post.mediaNote}
              </p>
            )}
          </div>

          <SelectField label={SOCIAL_EDITOR_COPY.about} value={fields.about} disabled={!editable} onChange={(e) => set({ about: e.target.value })} options={aboutOptions} />

          {post.status !== 'posted' && (
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">
                {SOCIAL_EDITOR_COPY.checks}
                <span className="ml-2 font-normal text-fg-muted">
                  {SOCIAL_EDITOR_COPY.format(SOCIAL_FORMATS.find((f) => f.id === format)?.label ?? format)}
                </span>
              </h2>
              {problems.length === 0 ? (
                <p className="flex items-center gap-1.5 text-sm text-green">
                  <Check size={ICON_SIZE.button} />
                  {SOCIAL_EDITOR_COPY.checksOk}
                </p>
              ) : (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-danger">
                  {problems.map((p) => (
                    <li key={p.code}>{problemText(p)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {editable && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} disabled={pending || !dirty} variant={post.status === 'draft' ? 'secondary' : 'primary'}>
                {SOCIAL_EDITOR_COPY.save}
              </Button>
              {post.status === 'draft' && (
                <Button onClick={approve} disabled={pending || problems.length > 0}>
                  <Check size={ICON_SIZE.button} />
                  {SOCIAL_POSTS_COPY.approve}
                </Button>
              )}
            </div>
          )}
        </Card>

        {!readOnly && (
          <div className="flex flex-wrap items-end gap-3">
            <SelectField
              label={SOCIAL_EDITOR_COPY.copyTo}
              value=""
              disabled={pending}
              onChange={(e) => copyTo(e.target.value)}
              options={[
                { value: '', label: SOCIAL_EDITOR_COPY.copyTo },
                ...SOCIAL_PLATFORMS.map((p) => ({ value: p.id, label: SOCIAL_EDITOR_COPY.copyToPlatform(p.label) })),
              ]}
              hideLabel
            />
            {post.status !== 'publishing' &&
              (confirmDelete ? (
                <span className="flex flex-wrap items-center gap-2">
                  <Button variant="danger" onClick={remove} disabled={pending}>
                    <Trash2 size={ICON_SIZE.button} />
                    {SOCIAL_EDITOR_COPY.confirmDelete}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                    <X size={ICON_SIZE.button} />
                  </Button>
                  <span className="w-full text-xs text-fg-muted">{SOCIAL_EDITOR_COPY.deleteHint}</span>
                </span>
              ) : (
                <Button variant="ghost" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={ICON_SIZE.button} />
                  {SOCIAL_EDITOR_COPY.delete}
                </Button>
              ))}
          </div>
        )}
      </div>

      <aside className="flex min-w-0 flex-col gap-5">
        <PublishPanel
          bandId={bandId}
          post={post}
          readOnly={readOnly}
          problems={problems.length}
          publicUrl={publicUrl}
          beforeAction={saveNow}
          caption={fields.body}
          media={media}
        />
        {post.status === 'posted' && <MetricsPanel bandId={bandId} post={post} readOnly={readOnly} />}
      </aside>
    </div>
  );
}
