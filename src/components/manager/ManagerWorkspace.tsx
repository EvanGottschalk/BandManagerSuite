'use client';

import { MessageSquare, NotebookPen, Plus } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { BAND_MANAGER_STARTER_PROMPTS } from '@config/ai_prompts';
import { MANAGER_COPY, NOTES_COPY } from '@config/copy';
import { FULL_HEIGHT_PAGE_CLASSES, ICON_SIZE } from '@config/ui_config';
import { ChatPanel } from '@/components/chat/ChatPanel';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import type { ChatItem } from '@/lib/ai/chat';
import { cn } from '@/lib/cn';
import type { ThreadSummary } from '@/server/ai/chat/queries';
import type { ManagerNoteView } from '@/server/notes/schema';
import { NotesPanel } from './NotesPanel';
import { ThreadList } from './ThreadList';
import { UsageMeter } from './UsageMeter';

export type ManagerWorkspaceProps = {
  title: string;
  basePath: string;
  bandId: string;
  canWrite: boolean;
  threads: ThreadSummary[];
  thread: { id: string; items: ChatItem[]; lastRowId: string | null } | null;
  notes: ManagerNoteView[];
  usage: { ratio: number; low: boolean; exhausted: boolean };
  initialDraft?: string; // Pre-filled message on a new chat
};

/**
 * Band Manager section. Desktop: threads | chat | notes (notes column from xl up).
 * Smaller screens: the chat fills the page; threads and notes open as sheets.
 */
export function ManagerWorkspace(props: ManagerWorkspaceProps) {
  const { bandId, basePath, canWrite, thread } = props;
  const [sheet, setSheet] = useState<'threads' | 'notes' | null>(null);
  const threadHref = useCallback((id: string) => `${basePath}/${id}`, [basePath]);

  const threadList = (onNavigate?: () => void) => (
    <ThreadList
      bandId={bandId}
      threads={props.threads}
      activeId={thread?.id ?? null}
      basePath={basePath}
      canWrite={canWrite}
      onNavigate={onNavigate}
    />
  );
  const notesPanel = <NotesPanel bandId={bandId} notes={props.notes} canWrite={canWrite} />;

  return (
    <div className={cn('flex flex-col gap-4', FULL_HEIGHT_PAGE_CLASSES)}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="truncate text-2xl font-semibold tracking-tight italic sm:text-3xl">{props.title}</h1>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setSheet('threads')}>
            <MessageSquare size={ICON_SIZE.button} />
            {MANAGER_COPY.threadsButton}
          </Button>
          <Button variant="secondary" size="sm" className="xl:hidden" onClick={() => setSheet('notes')}>
            <NotebookPen size={ICON_SIZE.button} />
            {MANAGER_COPY.notesButton}
          </Button>
          {canWrite && thread && (
            <Link href={basePath} className={buttonClasses('primary', 'sm', 'lg:hidden')} aria-label={MANAGER_COPY.newChat}>
              <Plus size={ICON_SIZE.button} />
            </Link>
          )}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_18rem]">
        <aside className="hidden min-h-0 flex-col justify-between gap-4 lg:flex">
          {threadList()}
          <UsageMeter {...props.usage} />
        </aside>

        <section className="min-h-0">
          <ChatPanel
            // A fresh panel per thread, so live state never leaks between conversations.
            key={thread?.id ?? 'new'}
            bandId={bandId}
            section="band_manager"
            threadId={thread?.id ?? null}
            items={thread?.items ?? []}
            lastRowId={thread?.lastRowId ?? null}
            canWrite={canWrite}
            threadHref={threadHref}
            placeholder={MANAGER_COPY.inputPlaceholder}
            initialDraft={thread ? undefined : props.initialDraft}
            empty={{
              title: MANAGER_COPY.emptyTitle,
              body: MANAGER_COPY.emptyBody,
              starterHeading: MANAGER_COPY.starterHeading,
              starters: BAND_MANAGER_STARTER_PROMPTS,
            }}
          />
        </section>

        <aside className="hidden min-h-0 overflow-y-auto border-l border-line pl-6 xl:block">{notesPanel}</aside>
      </div>

      <Modal open={sheet === 'threads'} onOpenChange={(open) => !open && setSheet(null)} title={MANAGER_COPY.threadsHeading}>
        <div className="flex flex-col gap-6">
          {threadList(() => setSheet(null))}
          <UsageMeter {...props.usage} />
        </div>
      </Modal>
      <Modal open={sheet === 'notes'} onOpenChange={(open) => !open && setSheet(null)} title={NOTES_COPY.heading}>
        {notesPanel}
      </Modal>
    </div>
  );
}
