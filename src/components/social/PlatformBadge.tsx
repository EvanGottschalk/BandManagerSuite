'use client';

import type { SocialPostStatus } from '@/generated/prisma/enums';
import { seriesColor } from '@/components/music/charts/Charts';
import { ToneChip } from '@/components/ui/ToneChip';
import { cn } from '@/lib/cn';
import { platformInfo, postStatusInfo } from '@/lib/social/posts';

/** A platform's color dot (its fixed chart slot, so it matches the analytics charts). */
export function PlatformDot({ platform, className }: { platform: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-2.5 shrink-0 rounded-full', className)}
      style={{ backgroundColor: seriesColor(platformInfo(platform).chartSlot) }}
    />
  );
}

/** Dot + platform name (the name always shows, so color is never the only cue). */
export function PlatformBadge({ platform, className }: { platform: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted', className)}>
      <PlatformDot platform={platform} />
      {platformInfo(platform).label}
    </span>
  );
}

export function PostStatusChip({ status }: { status: SocialPostStatus }) {
  const info = postStatusInfo(status);
  return <ToneChip tone={info.tone} label={info.label} hint={info.hint} />;
}
