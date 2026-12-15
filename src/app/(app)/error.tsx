'use client';

import { TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { APP_STATE_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';

/** A section's page failed: shown inside the app frame, so navigation keeps working. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex min-h-[40vh] flex-col items-center justify-center gap-4 text-center">
      <TriangleAlert size={ICON_SIZE.emptyState} className="text-danger" aria-hidden />
      <h1 className="text-2xl font-semibold tracking-tight italic">{APP_STATE_COPY.sectionErrorTitle}</h1>
      <p className="max-w-md text-fg-muted">{APP_STATE_COPY.sectionErrorBody}</p>
      <Button onClick={reset}>{APP_STATE_COPY.retry}</Button>
    </div>
  );
}
