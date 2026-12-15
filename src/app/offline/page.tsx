import type { Metadata } from 'next';
import { WifiOff } from 'lucide-react';
import { PWA_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { CenteredFrame } from '@/components/brand/CenteredFrame';
import { ReloadButton } from '@/components/pwa/ReloadButton';

export const metadata: Metadata = { title: PWA_COPY.offlineTitle };

/** Shown by the service worker when a page can't load without a connection. */
export default function OfflinePage() {
  return (
    <CenteredFrame>
      <div className="flex flex-col items-center gap-4 text-center">
        <WifiOff size={ICON_SIZE.emptyState} className="text-fg-subtle" aria-hidden />
        <h1 className="text-2xl font-semibold tracking-tight italic">{PWA_COPY.offlineTitle}</h1>
        <p className="max-w-sm text-fg-muted">{PWA_COPY.offlineBody}</p>
        <ReloadButton label={PWA_COPY.retry} />
      </div>
    </CenteredFrame>
  );
}
