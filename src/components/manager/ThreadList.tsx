'use client';

import { MessageSquare, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { MANAGER_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { cn } from '@/lib/cn';
import { deleteThreadAction } from '@/server/ai/chat/actions';
import type { ThreadSummary } from '@/server/ai/chat/queries';

/** The band's conversations, newest activity first, with "New chat" and delete. */
export function ThreadList({
  bandId,
  threads,
  activeId,
  basePath,
  canWrite,
  onNavigate,
}: {
  bandId: string;
  threads: ThreadSummary[];
  activeId: string | null;
  basePath: string;
  canWrite: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(threadId: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteThreadAction(bandId, threadId);
      if (!result.ok) setError(result.error);
      else if (threadId === activeId) router.push(basePath);
    });
  }

  return (
    <div className="flex min-h-0 flex-col gap-3">
      {canWrite && (
        <Link href={basePath} onClick={onNavigate} className={buttonClasses('secondary', 'md', 'w-full')}>
          <Plus size={ICON_SIZE.button} />
          {MANAGER_COPY.newChat}
        </Link>
      )}
      <p className="px-2 text-xs font-medium tracking-wide text-fg-subtle uppercase">{MANAGER_COPY.threadsHeading}</p>
      {error && <Notice tone="danger">{error}</Notice>}
      {threads.length === 0 ? (
        <p className="px-2 text-sm text-fg-muted">{MANAGER_COPY.noThreads}</p>
      ) : (
        <ul className="-mx-1 flex min-h-0 flex-col gap-0.5 overflow-y-auto px-1" aria-busy={pending || undefined}>
          {threads.map((t) => {
            const active = t.id === activeId;
            return (
              <li key={t.id} className="group relative">
                <Link
                  href={`${basePath}/${t.id}`}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-control py-2 pr-10 pl-3 text-sm transition-colors',
                    active ? 'bg-purple-soft font-medium text-fg' : 'text-fg-muted hover:bg-surface-hover hover:text-fg',
                  )}
                >
                  <MessageSquare size={ICON_SIZE.menu} className="shrink-0" />
                  <span className="truncate">{t.title || MANAGER_COPY.untitled}</span>
                </Link>
                {canWrite &&
                  (confirmingId === t.id ? (
                    <Button
                      variant="danger"
                      size="sm"
                      className="absolute top-1/2 right-1 -translate-y-1/2"
                      onClick={() => remove(t.id)}
                      onBlur={() => setConfirmingId(null)}
                      disabled={pending}
                      autoFocus
                    >
                      {MANAGER_COPY.confirmDelete}
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={MANAGER_COPY.deleteThread}
                      className="absolute top-1/2 right-1 size-8 -translate-y-1/2 px-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
                      onClick={() => setConfirmingId(t.id)}
                      disabled={pending}
                    >
                      <Trash2 size={ICON_SIZE.menu} />
                    </Button>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
