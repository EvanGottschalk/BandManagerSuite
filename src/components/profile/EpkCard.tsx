'use client';

import { Check, Copy, ExternalLink } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
import { EPK_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { setEpkPublishedAction } from '@/server/profile/actions';

// How long the "Copied" confirmation stays visible.
const COPIED_RESET_MS = 2000;

const subscribeNever = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => '';

/** Publish / unpublish the public EPK and share its link. Only owners can change it. */
export function EpkCard({
  bandId,
  epkPath,
  published,
  canPublish,
}: {
  bandId: string;
  epkPath: string;
  published: boolean;
  canPublish: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // The page origin is only known in the browser ('' during server rendering).
  const origin = useSyncExternalStore(subscribeNever, getOrigin, getServerOrigin);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_RESET_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const url = `${origin}${epkPath}`;

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await setEpkPublishedAction(bandId, !published);
      if (!result.ok) setError(result.error);
    });
  }

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{EPK_COPY.cardTitle}</h2>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
            published ? 'bg-green-soft text-green' : 'bg-surface-raised text-fg-subtle',
          )}
        >
          <span className={cn('size-1.5 rounded-full bg-current')} />
          {published ? EPK_COPY.statusLive : EPK_COPY.statusOff}
        </span>
      </div>
      <p className="mt-2 text-sm text-fg-muted">{EPK_COPY.cardBody}</p>

      {published && (
        <div className="mt-4 flex items-center gap-2 rounded-control border border-line bg-surface-raised py-1.5 pr-1.5 pl-3">
          <span className="min-w-0 flex-1 truncate text-sm text-fg-muted">{url}</span>
          <Button variant="ghost" size="sm" onClick={copy} aria-live="polite">
            {copied ? <Check size={ICON_SIZE.button} /> : <Copy size={ICON_SIZE.button} />}
            {copied ? EPK_COPY.copied : EPK_COPY.copyLink}
          </Button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {canPublish && (
          <Button variant={published ? 'secondary' : 'primary'} size="sm" onClick={toggle} disabled={pending}>
            {pending ? <ThreeDotLoader className={published ? undefined : 'text-on-purple'} /> : null}
            {published ? EPK_COPY.unpublish : EPK_COPY.publish}
          </Button>
        )}
        {published && (
          <a href={epkPath} target="_blank" rel="noreferrer" className={buttonClasses('ghost', 'sm')}>
            <ExternalLink size={ICON_SIZE.button} />
            {EPK_COPY.open}
          </a>
        )}
      </div>

      {!canPublish && <p className="mt-3 text-xs text-fg-subtle">{EPK_COPY.ownerOnly}</p>}
      {error && (
        <Notice tone="danger" className="mt-3">
          {error}
        </Notice>
      )}
    </Card>
  );
}
