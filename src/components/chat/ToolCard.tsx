'use client';

import { ArrowRight, Check, NotebookPen, Search, X } from 'lucide-react';
import Link from 'next/link';
import { MANAGER_NOTE_KINDS } from '@config/ai';
import { CHAT_COPY, NOTES_COPY, TOOL_CARD_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import type { ChatPart } from '@/lib/ai/chat';
import { cn } from '@/lib/cn';

type ToolPart = Extract<ChatPart, { type: 'tool' }>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNoteKind = (v: unknown): v is (typeof MANAGER_NOTE_KINDS)[number] =>
  typeof v === 'string' && (MANAGER_NOTE_KINDS as readonly string[]).includes(v);

/**
 * A tool call inside an assistant reply. `onDecide` is passed only when the user can
 * confirm or decline it right now; `decision` is their choice while other calls still wait.
 */
export function ToolCard({
  part,
  decision,
  onDecide,
}: {
  part: ToolPart;
  decision?: boolean;
  onDecide?: (approve: boolean) => void;
}) {
  if (part.name === 'link_to_page') return <PageLinkCard part={part} />;
  if (part.name === 'save_manager_note') return <NoteCard part={part} decision={decision} onDecide={onDecide} />;
  return <LookupChip part={part} />;
}

function PageLinkCard({ part }: { part: ToolPart }) {
  const data = isRecord(part.data) ? part.data : null;
  const href = typeof data?.href === 'string' && data.href.startsWith('/') ? data.href : null;
  if (part.status !== 'ok' || !href) return null;
  return (
    <Link href={href} className={buttonClasses('secondary', 'sm', 'my-1 self-start')}>
      {typeof data?.label === 'string' ? data.label : TOOL_CARD_COPY.link_to_page}
      <ArrowRight size={ICON_SIZE.button} />
    </Link>
  );
}

function LookupChip({ part }: { part: ToolPart }) {
  const label = part.name in TOOL_CARD_COPY ? TOOL_CARD_COPY[part.name as keyof typeof TOOL_CARD_COPY] : TOOL_CARD_COPY.unknown;
  return (
    <p className="my-1 inline-flex items-center gap-2 self-start rounded-full border border-line px-3 py-1 text-xs text-fg-muted">
      <Search size={ICON_SIZE.chip} />
      <span>{label}</span>
      {part.status === 'running' ? (
        <ThreeDotLoader label={CHAT_COPY.toolStatus.running} />
      ) : (
        part.status !== 'ok' && <span className="text-danger">{CHAT_COPY.toolStatus[part.status]}</span>
      )}
    </p>
  );
}

function NoteCard({
  part,
  decision,
  onDecide,
}: {
  part: ToolPart;
  decision?: boolean;
  onDecide?: (approve: boolean) => void;
}) {
  const input = isRecord(part.input) ? part.input : {};
  const kind = isNoteKind(input.kind) ? input.kind : null;
  const text = typeof input.text === 'string' ? input.text : '';
  const done = part.status === 'ok';

  return (
    <div
      className={cn(
        'my-2 flex flex-col gap-3 rounded-card border-brand p-4',
        part.status === 'pending' ? 'border-purple bg-purple-soft' : 'border-line',
      )}
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        <NotebookPen size={ICON_SIZE.button} className="text-purple" />
        <span>{TOOL_CARD_COPY.save_manager_note}</span>
        {kind && (
          <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs font-medium">
            {NOTES_COPY.kinds[kind]}
          </span>
        )}
      </div>
      <p className="text-sm">{text}</p>

      {part.status === 'pending' && onDecide && decision === undefined ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onDecide(true)}>
            <Check size={ICON_SIZE.button} />
            {CHAT_COPY.confirm}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onDecide(false)}>
            <X size={ICON_SIZE.button} />
            {CHAT_COPY.decline}
          </Button>
        </div>
      ) : (
        <p className={cn('text-xs font-medium', done ? 'text-green' : 'text-fg-subtle')}>
          {decision === undefined ? CHAT_COPY.toolStatus[part.status] : decision ? CHAT_COPY.decisionYes : CHAT_COPY.decisionNo}
        </p>
      )}
    </div>
  );
}
