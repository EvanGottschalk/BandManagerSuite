'use client';

import { CloudOff, Download, ImageUp, Pencil, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState, useTransition } from 'react';
import { FORM_COPY, MEDIA_COPY } from '@config/copy';
import { MEDIA_KINDS, MEDIA_MIME_TYPES } from '@config/media';
import { ICON_SIZE } from '@config/ui_config';
import type { MediaKind } from '@/generated/prisma/enums';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/format';
import { deleteMediaAction } from '@/server/media/actions';
import type { MediaItem } from '@/server/profile/queries';
import { MediaEditForm } from './MediaEditForm';
import { MediaPreview } from './MediaPreview';
import { useMediaUpload } from './useMediaUpload';

const ACCEPT = [...new Set(Object.values(MEDIA_MIME_TYPES).flat())].join(',');
const GRID_SIZES = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw';

/** The media library: filter by type, upload (with progress), edit, download, delete. */
export function MediaLibrary({
  bandId,
  items,
  readOnly,
  storageReady,
}: {
  bandId: string;
  items: MediaItem[];
  readOnly: boolean;
  storageReady: boolean;
}) {
  const [filter, setFilter] = useState<MediaKind | 'all'>('all');
  const [editing, setEditing] = useState<MediaItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const { upload, uploads, errors, clearErrors } = useMediaUpload(bandId);

  const counts = useMemo(() => {
    const result: Partial<Record<MediaKind, number>> = {};
    for (const item of items) result[item.kind] = (result[item.kind] ?? 0) + 1;
    return result;
  }, [items]);
  const visible = filter === 'all' ? items : items.filter((i) => i.kind === filter);
  const canUpload = storageReady && !readOnly;

  function remove(item: MediaItem) {
    setActionError(null);
    startDelete(async () => {
      const result = await deleteMediaAction(bandId, item.id);
      if (!result.ok) setActionError(result.error);
    });
  }

  if (!storageReady) {
    return (
      <Card>
        <EmptyState icon={CloudOff} title={MEDIA_COPY.storageMissingTitle}>
          <p>{MEDIA_COPY.storageMissingBody}</p>
        </EmptyState>
      </Card>
    );
  }

  const uploadButton = canUpload && (
    <>
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) void upload(files);
        }}
      />
      <Button onClick={() => fileInput.current?.click()}>
        <Upload size={ICON_SIZE.button} />
        {MEDIA_COPY.upload}
      </Button>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      {readOnly && <Notice tone="info">{FORM_COPY.readOnly}</Notice>}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label={MEDIA_COPY.filterLabel} className="-mx-1 overflow-x-auto px-1">
          <div className="flex w-max gap-2">
            {(['all', ...MEDIA_KINDS] as const).map((kind) => {
              const count = kind === 'all' ? items.length : (counts[kind] ?? 0);
              const active = filter === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(kind)}
                  className={cn(
                    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-brand px-3.5 text-sm transition-colors',
                    active ? 'border-purple/45 bg-purple-soft text-fg' : 'border-line text-fg-muted hover:bg-surface-hover',
                  )}
                >
                  {kind === 'all' ? MEDIA_COPY.filterAll : MEDIA_COPY.kindPluralLabels[kind]}
                  <span className="text-xs text-fg-subtle tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
        {items.length > 0 && uploadButton}
      </div>

      {uploads.length > 0 && (
        <ul className="flex flex-col gap-2" aria-live="polite">
          {uploads.map((u) => (
            <li key={u.key} className="rounded-control border border-line bg-surface p-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate">{u.name}</span>
                <span className="shrink-0 text-fg-subtle tabular-nums">{`${Math.round(u.progress * 100)}%`}</span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-raised">
                <div className="h-full rounded-full bg-purple transition-[width]" style={{ width: `${u.progress * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {(errors.length > 0 || actionError) && (
        <div className="flex flex-col gap-2">
          {[...errors, ...(actionError ? [actionError] : [])].map((message) => (
            <Notice key={message} tone="danger">
              {message}
            </Notice>
          ))}
          <Button variant="ghost" size="sm" className="self-start" onClick={() => { clearErrors(); setActionError(null); }}>
            {MEDIA_COPY.dismiss}
          </Button>
        </div>
      )}

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={ImageUp} title={MEDIA_COPY.emptyTitle} actions={uploadButton}>
            <p>{MEDIA_COPY.emptyBody}</p>
          </EmptyState>
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState icon={ImageUp} title={MEDIA_COPY.emptyFilteredTitle}>
            <p>{MEDIA_COPY.emptyFilteredBody}</p>
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy={deleting || undefined}>
          {visible.map((item) => (
            <li key={item.id}>
              <MediaCard
                item={item}
                readOnly={readOnly}
                busy={deleting}
                onEdit={() => setEditing(item)}
                onRemove={() => remove(item)}
              />
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <Modal open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} title={MEDIA_COPY.dialogTitle}>
          {editing && <MediaEditForm key={editing.id} bandId={bandId} item={editing} onDone={() => setEditing(null)} />}
        </Modal>
      )}
    </div>
  );
}

function MediaCard({
  item,
  readOnly,
  busy,
  onEdit,
  onRemove,
}: {
  item: MediaItem;
  readOnly: boolean;
  busy: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const iconButton = 'size-8 px-0';

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface">
      <MediaPreview item={item} sizes={GRID_SIZES} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate font-medium">{item.caption || item.fileName}</p>
          <p className="mt-0.5 text-xs text-fg-subtle">
            {MEDIA_COPY.kindLabels[item.kind]}
            {' · '}
            {formatBytes(item.sizeBytes)}
          </p>
        </div>
        {(item.inEpk || item.tags.length > 0) && (
          <ul className="flex flex-wrap gap-1.5">
            {item.inEpk && (
              <li className="rounded-full bg-green-soft px-2 py-0.5 text-xs font-semibold text-green">{MEDIA_COPY.inEpkBadge}</li>
            )}
            {item.tags.map((tag) => (
              <li key={tag} className="rounded-full border-brand border-line px-2 py-0.5 text-xs text-fg-muted">
                {tag}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex items-center gap-1 pt-1">
          {item.downloadUrl && (
            <a href={item.downloadUrl} className={buttonClasses('ghost', 'sm', iconButton)} aria-label={MEDIA_COPY.download}>
              <Download size={ICON_SIZE.button} />
            </a>
          )}
          {!readOnly && (
            <>
              <Button variant="ghost" size="sm" onClick={onEdit} disabled={busy}>
                <Pencil size={ICON_SIZE.button} />
                {MEDIA_COPY.edit}
              </Button>
              <span className="ml-auto">
                {confirming ? (
                  <Button variant="danger" size="sm" onClick={onRemove} onBlur={() => setConfirming(false)} disabled={busy} autoFocus>
                    {MEDIA_COPY.confirmRemove}
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" className={iconButton} aria-label={MEDIA_COPY.remove} onClick={() => setConfirming(true)} disabled={busy}>
                    <Trash2 size={ICON_SIZE.button} />
                  </Button>
                )}
              </span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
