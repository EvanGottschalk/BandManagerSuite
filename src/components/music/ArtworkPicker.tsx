'use client';

import { Check, ImagePlus, Upload } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState, useTransition } from 'react';
import { ARTWORK_COPY } from '@config/copy';
import { MEDIA_MIME_TYPES } from '@config/media';
import { ICON_SIZE } from '@config/ui_config';
import { useMediaUpload } from '@/components/media/useMediaUpload';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { setReleaseArtworkAction } from '@/server/music/actions';
import type { ImageAssetOption } from '@/server/music/queries';

/** "Choose artwork" button and dialog: pick a library image or upload a new one. */
export function ArtworkPicker({
  bandId,
  releaseId,
  currentAssetId,
  hasArtwork,
  images,
  storageReady,
}: {
  bandId: string;
  releaseId: string;
  currentAssetId: string | null;
  hasArtwork: boolean;
  images: ImageAssetOption[];
  storageReady: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { upload, uploads, errors } = useMediaUpload(bandId);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploading = uploads.length > 0;

  function choose(assetId: string | null) {
    setError(null);
    startTransition(async () => {
      const result = await setReleaseArtworkAction(bandId, releaseId, assetId);
      if (result.ok) setOpen(false);
      else setError(result.error);
    });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const [assetId] = await upload([file]);
    if (assetId) choose(assetId);
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <ImagePlus size={ICON_SIZE.button} />
        {hasArtwork ? ARTWORK_COPY.change : ARTWORK_COPY.choose}
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={ARTWORK_COPY.dialogTitle} description={ARTWORK_COPY.dialogBody}>
        <div className="flex flex-col gap-4" aria-busy={pending || uploading || undefined}>
          {(error || errors.length > 0) && <Notice tone="danger">{error ?? errors.join(' ')}</Notice>}

          {images.length === 0 ? (
            <p className="text-sm text-fg-muted">{ARTWORK_COPY.empty}</p>
          ) : (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {images.map((image) => {
                const selected = image.id === currentAssetId;
                return (
                  <li key={image.id}>
                    <button
                      type="button"
                      onClick={() => choose(image.id)}
                      disabled={pending || uploading}
                      aria-pressed={selected}
                      aria-label={selected ? `${ARTWORK_COPY.selected}: ${image.fileName}` : image.fileName}
                      className={cn(
                        'relative block aspect-square w-full cursor-pointer overflow-hidden rounded-control border-brand bg-surface-raised',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple disabled:cursor-wait',
                        selected ? 'border-purple' : 'border-line hover:border-fg-subtle',
                      )}
                    >
                      {image.viewUrl && <Image src={image.viewUrl} alt="" fill unoptimized sizes="120px" className="object-cover" />}
                      {selected && (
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

          {!storageReady && <Notice tone="info">{ARTWORK_COPY.storageMissing}</Notice>}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            {currentAssetId ? (
              <Button variant="ghost" onClick={() => choose(null)} disabled={pending || uploading}>
                {ARTWORK_COPY.remove}
              </Button>
            ) : (
              <span />
            )}
            {storageReady && (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept={MEDIA_MIME_TYPES.photo.join(',')}
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    void onFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <Button onClick={() => fileInput.current?.click()} disabled={pending || uploading}>
                  {uploading ? (
                    <ThreeDotLoader className="text-on-purple" label={ARTWORK_COPY.uploading} />
                  ) : (
                    <>
                      <Upload size={ICON_SIZE.button} />
                      {ARTWORK_COPY.upload}
                    </>
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
