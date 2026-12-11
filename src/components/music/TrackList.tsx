'use client';

import { ArrowDown, ArrowUp, ChartLine, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { MANUAL_STAT_COPY, TRACK_COPY } from '@config/copy';
import { MUSIC_TABS, STATS_PARAMS, TRACK_FORM_LIMITS } from '@config/music';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import type { SelectOption } from '@/components/ui/SelectField';
import { formatDuration, formatNumber } from '@/lib/format';
import { deleteTrackAction, moveTrackAction } from '@/server/music/actions';
import type { TrackView } from '@/server/music/queries';
import { ManualStatForm, TrackForm } from './MusicForms';

const STATS_HREF = MUSIC_TABS.find((t) => t.id === 'stats')!.href;
const ICON_BUTTON = 'size-8 px-0';

type Dialog = { kind: 'add' } | { kind: 'edit'; track: TrackView } | { kind: 'numbers'; track: TrackView } | null;

/**
 * Tracks with edit / numbers / stats / remove actions. On a release (`releaseId` set) tracks are
 * numbered and can be reordered and added; loose tracks get a release picker instead.
 */
export function TrackList({
  bandId,
  tracks,
  releaseId,
  releaseOptions,
  readOnly,
}: {
  bandId: string;
  tracks: TrackView[];
  releaseId: string | null;
  releaseOptions?: SelectOption[];
  readOnly: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const onRelease = releaseId !== null;
  const atLimit = onRelease && tracks.length >= TRACK_FORM_LIMITS.maxTracksPerRelease;

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
    });
  }

  const close = () => setDialog(null);

  return (
    <div className="flex flex-col gap-3">
      {error && <Notice tone="danger">{error}</Notice>}
      {tracks.length === 0 ? (
        <p className="text-sm text-fg-muted">{TRACK_COPY.empty}</p>
      ) : (
        <ol className="divide-y divide-line rounded-card border border-line" aria-busy={pending || undefined}>
          {tracks.map((track, index) => (
            <li key={track.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex min-w-0 flex-1 items-baseline gap-3">
                {onRelease && <span className="w-6 shrink-0 text-right text-sm text-fg-subtle tabular-nums">{index + 1}</span>}
                <div className="min-w-0">
                  <p className="truncate font-medium">{track.title}</p>
                  <p className="flex flex-wrap gap-x-3 text-xs text-fg-subtle">
                    {track.durationSec !== null && <span className="tabular-nums">{formatDuration(track.durationSec)}</span>}
                    {track.isrc && <span className="font-mono">{track.isrc}</span>}
                    {track.popularity !== null && <span>{TRACK_COPY.popularity(track.popularity)}</span>}
                  </p>
                </div>
              </div>
              <p className="text-sm text-fg-muted tabular-nums sm:w-36 sm:text-right">{TRACK_COPY.total(formatNumber(track.streams12m))}</p>
              <div className="flex shrink-0 items-center gap-1">
                <Link
                  href={`${STATS_HREF}?${STATS_PARAMS.tracks}=${track.id}`}
                  aria-label={`${TRACK_COPY.stats}: ${track.title}`}
                  className={buttonClasses('ghost', 'sm', ICON_BUTTON)}
                >
                  <ChartLine size={ICON_SIZE.button} />
                </Link>
                {!readOnly && (
                  <TrackRowActions
                    disabled={pending}
                    canMove={onRelease}
                    isFirst={index === 0}
                    isLast={index === tracks.length - 1}
                    title={track.title}
                    onEdit={() => setDialog({ kind: 'edit', track })}
                    onNumbers={() => setDialog({ kind: 'numbers', track })}
                    onMove={(direction) => run(() => moveTrackAction(bandId, track.id, direction))}
                    onRemove={() => run(() => deleteTrackAction(bandId, track.id))}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {!readOnly && onRelease && (
        <div>
          <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: 'add' })} disabled={atLimit}>
            <Plus size={ICON_SIZE.button} />
            {TRACK_COPY.add}
          </Button>
          {atLimit && <p className="mt-2 text-xs text-fg-subtle">{TRACK_COPY.limitReached}</p>}
        </div>
      )}

      {!readOnly && (
        <Modal
          open={dialog !== null}
          onOpenChange={(open) => !open && close()}
          title={
            dialog?.kind === 'numbers'
              ? MANUAL_STAT_COPY.dialogTitle(dialog.track.title)
              : dialog?.kind === 'edit'
                ? TRACK_COPY.dialogEditTitle
                : TRACK_COPY.dialogAddTitle
          }
          description={dialog?.kind === 'numbers' ? MANUAL_STAT_COPY.body : undefined}
        >
          {dialog?.kind === 'numbers' && <ManualStatForm key={dialog.track.id} bandId={bandId} trackId={dialog.track.id} onDone={close} />}
          {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
            <TrackForm
              key={dialog.kind === 'edit' ? dialog.track.id : 'new'}
              bandId={bandId}
              track={dialog.kind === 'edit' ? dialog.track : null}
              releaseId={releaseId}
              releaseOptions={onRelease ? undefined : releaseOptions}
              onDone={close}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function TrackRowActions({
  disabled,
  canMove,
  isFirst,
  isLast,
  title,
  onEdit,
  onNumbers,
  onMove,
  onRemove,
}: {
  disabled: boolean;
  canMove: boolean;
  isFirst: boolean;
  isLast: boolean;
  title: string;
  onEdit: () => void;
  onNumbers: () => void;
  onMove: (direction: 'up' | 'down') => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" className={ICON_BUTTON} aria-label={`${TRACK_COPY.addNumbers}: ${title}`} onClick={onNumbers} disabled={disabled}>
        <Plus size={ICON_SIZE.button} />
      </Button>
      {canMove && (
        <>
          <Button variant="ghost" size="sm" className={ICON_BUTTON} aria-label={TRACK_COPY.moveUp} disabled={disabled || isFirst} onClick={() => onMove('up')}>
            <ArrowUp size={ICON_SIZE.button} />
          </Button>
          <Button variant="ghost" size="sm" className={ICON_BUTTON} aria-label={TRACK_COPY.moveDown} disabled={disabled || isLast} onClick={() => onMove('down')}>
            <ArrowDown size={ICON_SIZE.button} />
          </Button>
        </>
      )}
      <Button variant="ghost" size="sm" className={ICON_BUTTON} aria-label={`${TRACK_COPY.edit}: ${title}`} onClick={onEdit} disabled={disabled}>
        <Pencil size={ICON_SIZE.button} />
      </Button>
      {confirming ? (
        <Button variant="danger" size="sm" onClick={onRemove} onBlur={() => setConfirming(false)} disabled={disabled} autoFocus>
          {TRACK_COPY.confirmRemove}
        </Button>
      ) : (
        <Button variant="ghost" size="sm" className={ICON_BUTTON} aria-label={`${TRACK_COPY.remove}: ${title}`} onClick={() => setConfirming(true)} disabled={disabled}>
          <Trash2 size={ICON_SIZE.button} />
        </Button>
      )}
    </>
  );
}
