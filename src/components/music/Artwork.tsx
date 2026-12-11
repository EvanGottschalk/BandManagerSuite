import { Disc3 } from 'lucide-react';
import Image from 'next/image';
import { ARTWORK_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { cn } from '@/lib/cn';

// Artwork comes from signed storage URLs or Spotify's image CDN, so it's served as-is (`unoptimized`).

/** Square release artwork, or a record icon when there is none. */
export function Artwork({
  src,
  title,
  sizes,
  className,
}: {
  src: string | null;
  title: string;
  sizes: string;
  className?: string;
}) {
  return (
    <div className={cn('relative aspect-square overflow-hidden rounded-control border border-line bg-surface-raised', className)}>
      {src ? (
        <Image src={src} alt={ARTWORK_COPY.alt(title)} fill unoptimized sizes={sizes} className="object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-fg-subtle">
          <Disc3 size={ICON_SIZE.emptyState} strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}
