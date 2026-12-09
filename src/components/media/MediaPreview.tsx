import { FileText, Music } from 'lucide-react';
import Image from 'next/image';
import { ICON_SIZE } from '@config/ui_config';
import { cn } from '@/lib/cn';
import type { MediaItem } from '@/server/profile/queries';

// Signed URLs change on every render and come from object storage, so Next's
// image optimizer can't cache them: images are served as-is (`unoptimized`).

/** Visual preview for a media item: image, inline player, or a file icon. */
export function MediaPreview({ item, sizes, className }: { item: MediaItem; sizes: string; className?: string }) {
  const frame = cn('relative aspect-[4/3] overflow-hidden bg-surface-raised', className);

  if ((item.kind === 'photo' || item.kind === 'logo') && item.viewUrl) {
    return (
      <div className={frame}>
        <Image
          src={item.viewUrl}
          alt={item.caption ?? item.fileName}
          fill
          unoptimized
          sizes={sizes}
          className={item.kind === 'logo' ? 'object-contain p-6' : 'object-cover'}
        />
      </div>
    );
  }

  if (item.kind === 'video' && item.viewUrl) {
    return (
      <div className={frame}>
        <video src={item.viewUrl} controls preload="metadata" className="size-full bg-canvas object-contain" />
      </div>
    );
  }

  if (item.kind === 'audio' && item.viewUrl) {
    return (
      <div className={cn(frame, 'flex flex-col items-center justify-center gap-4 p-4')}>
        <Music size={ICON_SIZE.emptyState} strokeWidth={1.5} className="text-purple" />
        <audio src={item.viewUrl} controls preload="none" className="w-full" />
      </div>
    );
  }

  return (
    <div className={cn(frame, 'flex items-center justify-center')}>
      <FileText size={ICON_SIZE.emptyState} strokeWidth={1.5} className="text-fg-subtle" />
    </div>
  );
}
