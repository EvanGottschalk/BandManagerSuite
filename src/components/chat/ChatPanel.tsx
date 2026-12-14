'use client';

import { ArrowUp, RotateCcw, Sparkles, Square } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AI_CHAT_LIMITS } from '@config/ai';
import { CHAT_COPY } from '@config/copy';
import { CHAT_UI, ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import type { ChatItem, ChatSectionId } from '@/lib/ai/chat';
import { LIVE_ASSISTANT_ID, mergeItems, pendingTools } from '@/lib/ai/liveTurn';
import { cn } from '@/lib/cn';
import { Markdown } from './Markdown';
import { ToolCard } from './ToolCard';
import { useChatStream } from './useChatStream';

export type ChatPanelProps = {
  bandId: string;
  section: ChatSectionId;
  threadId: string | null;
  items: ChatItem[];
  lastRowId: string | null;
  canWrite: boolean;
  threadHref: (id: string) => string;
  placeholder: string;
  empty: { title: string; body: string; starterHeading: string; starters: readonly string[] };
  initialDraft?: string; // Text placed in the message box when the panel opens
  onTurnEnd?: (threadId: string | null) => void; // Side-panel chats reload themselves (see useChatStream)
  compact?: boolean; // Narrow layout for side panels
};

/**
 * Streaming AI chat: messages (Markdown), tool cards with confirm buttons, starter prompts,
 * and the composer. Shared by the Band Manager and (later) the promotion guides.
 */
export function ChatPanel(props: ChatPanelProps) {
  const { bandId, section, threadId, lastRowId, canWrite } = props;
  const [draft, setDraft] = useState(props.initialDraft ?? '');
  const [decisions, setDecisions] = useState<Record<string, boolean>>({});
  const { live, streaming, error, send, stop } = useChatStream({
    bandId,
    section,
    threadId,
    lastRowId,
    threadHref: props.threadHref,
    onRestoreText: setDraft,
    onTurnEnd: props.onTurnEnd,
  });

  const items = useMemo(() => mergeItems(props.items, lastRowId, live), [props.items, lastRowId, live]);
  const pending = streaming ? [] : pendingTools(items);
  const lastItem = items.at(-1);
  const awaitingReply = !streaming && !error && lastItem?.kind === 'user' && Boolean(lastRowId);

  function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming || !canWrite) return;
    setDraft('');
    setDecisions({});
    void send({ type: 'message', text: trimmed });
  }

  function decide(id: string, approve: boolean) {
    const next = { ...decisions, [id]: approve };
    if (pending.every((p) => p.id in next)) {
      setDecisions({});
      void send({ type: 'confirm', decisions: next });
    } else {
      setDecisions(next);
    }
  }

  // Keep the newest message in view while the reader is near the bottom.
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (el) stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < CHAT_UI.stickToBottomThresholdPx;
  }, []);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [items, streaming, error]);

  const showThinking =
    streaming &&
    !(lastItem?.kind === 'assistant' && lastItem.id === LIVE_ASSISTANT_ID && lastItem.parts.at(-1)?.type === 'text');

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        role="log"
        aria-label={CHAT_COPY.logLabel}
        aria-busy={streaming || undefined}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 py-4 sm:px-4"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          {items.length === 0 && !streaming ? (
            <EmptyChat {...props.empty} disabled={!canWrite} onPick={submit} compact={props.compact} />
          ) : (
            items.map((item) =>
              item.kind === 'user' ? (
                <UserBubble key={item.id} text={item.text} />
              ) : (
                <div key={item.id} className="flex flex-col">
                  {item.parts.map((part, i) =>
                    part.type === 'text' ? (
                      part.text && <Markdown key={i}>{part.text}</Markdown>
                    ) : (
                      <ToolCard
                        key={part.id}
                        part={part}
                        decision={decisions[part.id]}
                        onDecide={
                          canWrite && pending.some((p) => p.id === part.id)
                            ? (approve) => decide(part.id, approve)
                            : undefined
                        }
                      />
                    ),
                  )}
                </div>
              ),
            )
          )}

          {showThinking && <ThreeDotLoader label={CHAT_COPY.thinking} className="py-2" />}
          {error && (
            <ErrorRow
              message={error.message}
              onRetry={error.retryable && canWrite && lastRowId ? () => send({ type: 'retry' }) : undefined}
            />
          )}
          {awaitingReply && canWrite && <ErrorRow message={CHAT_COPY.noReply} onRetry={() => send({ type: 'retry' })} />}
          {pending.length > 0 && canWrite && <p className="text-xs text-fg-subtle">{CHAT_COPY.awaitingHint}</p>}
        </div>
      </div>

      {canWrite ? (
        <Composer
          value={draft}
          onChange={setDraft}
          onSubmit={() => submit(draft)}
          onStop={stop}
          streaming={streaming}
          placeholder={props.placeholder}
        />
      ) : (
        <Notice tone="info" className="mx-auto w-full max-w-3xl">
          {CHAT_COPY.viewOnly}
        </Notice>
      )}
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p
        aria-label={CHAT_COPY.youLabel}
        className="max-w-[85%] rounded-card rounded-br-control bg-purple-soft px-4 py-2.5 whitespace-pre-wrap"
      >
        {text}
      </p>
    </div>
  );
}

function ErrorRow({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Notice tone="danger" className="flex-1">
        {message}
      </Notice>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCcw size={ICON_SIZE.button} />
          {CHAT_COPY.retry}
        </Button>
      )}
    </div>
  );
}

function EmptyChat({
  title,
  body,
  starterHeading,
  starters,
  disabled,
  onPick,
  compact = false,
}: ChatPanelProps['empty'] & { disabled: boolean; onPick: (text: string) => void; compact?: boolean }) {
  return (
    <div className={cn('flex flex-col items-center gap-6 text-center', compact ? 'py-6' : 'py-8 sm:py-16')}>
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-purple-soft text-purple">
        <Sparkles size={ICON_SIZE.nav} />
      </span>
      <div className="max-w-md">
        <h2 className={cn('font-semibold italic tracking-tight', compact ? 'text-xl' : 'text-2xl')}>{title}</h2>
        <p className={cn('mt-2 text-fg-muted', compact && 'text-sm')}>{body}</p>
      </div>
      {!disabled && (
        <div className="flex w-full max-w-xl flex-col gap-2">
          <p className="text-xs font-medium tracking-wide text-fg-subtle uppercase">{starterHeading}</p>
          <div className={cn('grid gap-2', !compact && 'sm:grid-cols-2')}>
            {starters.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onPick(s)}
                className="cursor-pointer rounded-card border border-line px-4 py-3 text-left text-sm transition-colors hover:border-purple hover:bg-surface-hover"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  streaming,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  streaming: boolean;
  placeholder: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Grow with the text up to the configured number of lines.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, CHAT_UI.composerMaxRows * CHAT_UI.composerLineHeightPx)}px`;
  }, [value]);

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSubmit();
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div
        className={cn(
          'flex items-end gap-2 rounded-card border border-line bg-surface-raised p-2 pl-4 transition-colors',
          'focus-within:border-purple focus-within:ring-3 focus-within:ring-purple-soft',
        )}
      >
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={AI_CHAT_LIMITS.messageMaxChars}
          placeholder={placeholder}
          aria-label={CHAT_COPY.inputLabel}
          className="min-h-10 flex-1 resize-none bg-transparent py-2 leading-6 text-fg placeholder:text-fg-subtle focus:outline-none"
        />
        {streaming ? (
          <Button variant="secondary" className="size-10 px-0" aria-label={CHAT_COPY.stop} onClick={onStop}>
            <Square size={ICON_SIZE.button} />
          </Button>
        ) : (
          <Button className="size-10 px-0" aria-label={CHAT_COPY.send} onClick={onSubmit} disabled={!value.trim()}>
            <ArrowUp size={ICON_SIZE.button} />
          </Button>
        )}
      </div>
      <p className="mt-1.5 hidden text-center text-xs text-fg-subtle sm:block">{CHAT_COPY.enterHint}</p>
    </div>
  );
}
