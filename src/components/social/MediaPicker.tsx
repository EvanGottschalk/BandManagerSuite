'use client';

import { Check, Film, ImagePlus, Upload } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { SOCIAL_EDITOR_COPY, SOCIAL_MEDIA_PICKER_COPY } from '@config/copy';
import { MEDIA_MIME_TYPES } from '@config/media';
import { ICON_SIZE } from '@config/ui_config';
import { useMediaUpload } from '@/components/media/useMediaUpload';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import type { MediaView } from '@/server/social/queries';

const ACCEPT = [...MEDIA_MIME_TYPES.photo, ...MEDIA_MIME_TYPES.video].join(',');

/** A media thumbnail: the image, or a film icon for videos (no video decoding in lists). */
export function MediaThumb({ media, className }: { media: Pick<MediaView, 'kind' | 'viewUrl'>; className?: string }) {
  return (
    <span className={cn('relative flex items-center justify-center overflow-hidden bg-surface-raised text-fg-subtle', className)}>
      {media.kind === 'video' ? (
        <Film size={ICON_SIZE.emptyState} />
      ) : media.viewUrl ? (
        <Image src={media.viewUrl} alt="" fill unoptimized sizes="160px" className="object-cover" />
      ) : null}
    </span>
  );
}

/**
 * "Add media" button and dialog: pick photos/videos from the library (several at once) or upload.
 * New uploads appear after the page refreshes; their ids are added straight away.
 */
export function MediaPicker({
  bandId,
  options,
  selected,
  storageReady,
  onAdd,
  disabled,
}: {
  bandId: string;
  options: MediaView[];
  selected: readonly string[];
  storageReady: boolean;
  onAdd: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const { upload, uploads, errors, clearErrors } = useMediaUpload(bandId);
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const uploading = uploads.length > 0;
  const available = options.filter((o) => !selected.includes(o.id));

  function toggle(id: string) {
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  function finish() {
    if (picked.length) onAdd(picked);
    setPicked([]);
    clearErrors();
    setOpen(false);
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const ids = await upload([...files]);
    if (ids.length) {
      setPicked((list) => [...list, ...ids.filter((id) => !list.includes(id))]);
      router.refresh(); // Brings the new files into `options`
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} disabled={disabled}>
        <ImagePlus size={ICON_SIZE.button} />
        {SOCIAL_EDITOR_COPY.addMedia}
      </Button>
      <Modal open={open} onOpenChange={(o) => (o ? setOpen(true) : finish())} title={SOCIAL_MEDIA_PICKER_COPY.title} description={SOCIAL_MEDIA_PICKER_COPY.body} wide>
        <div className="flex flex-col gap-4" aria-busy={uploading || undefined}>
          {errors.length > 0 && <Notice tone="danger">{errors.join(' ')}</Notice>}
          {available.length === 0 ? (
            <p className="text-sm text-fg-muted">{SOCIAL_MEDIA_PICKER_COPY.empty}</p>
          ) : (
            <ul className="grid max-h-[55vh] grid-cols-3 gap-3 overflow-y-auto p-1 sm:grid-cols-5">
              {available.map((m) => {
                const on = picked.includes(m.id);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => toggle(m.id)}
                      aria-pressed={on}
                      aria-label={m.kind === 'video' ? `${SOCIAL_MEDIA_PICKER_COPY.video}: ${m.fileName}` : m.fileName}
                      title={m.fileName}
                      className={cn(
                        'relative block aspect-square w-full cursor-pointer overflow-hidden rounded-control border-brand',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple',
                        on ? 'border-purple' : 'border-line hover:border-fg-subtle',
                      )}
                    >
                      <MediaThumb media={m} className="size-full" />
                      {m.kind === 'video' && (
                        <span className="absolute bottom-1.5 left-1.5 max-w-[85%] truncate rounded-sm bg-surface/90 px-1 text-xs text-fg">{m.fileName}</span>
                      )}
                      {on && (
                        <span className="absolute top-1.5 right-1.5 inline-flex size-6 items-center justify-center rounded-full bg-purple text-on-purple">
                          <Check size={ICON_SIZE.chip} />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {picked.some((id) => !options.some((o) => o.id === id)) && (
            <p className="text-sm text-fg-muted">{SOCIAL_MEDIA_PICKER_COPY.selectedCount(picked.length)}</p>
          )}
          {!storageReady && <Notice tone="info">{SOCIAL_MEDIA_PICKER_COPY.storageMissing}</Notice>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            {storageReady ? (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept={ACCEPT}
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    void onFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={uploading}>
                  {uploading ? (
                    <ThreeDotLoader label={SOCIAL_MEDIA_PICKER_COPY.uploading} />
                  ) : (
                    <>
                      <Upload size={ICON_SIZE.button} />
                      {SOCIAL_MEDIA_PICKER_COPY.upload}
                    </>
                  )}
                </Button>
              </>
            ) : (
              <span />
            )}
            <Button onClick={finish} disabled={uploading}>
              {SOCIAL_MEDIA_PICKER_COPY.done(picked.length)}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
