'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { AI_CHAT_ROUTE } from '@config/ai';
import { AI_ERROR_COPY } from '@config/copy';
import { parseEventLines, type ChatInput, type ChatRequestBody, type ChatSectionId } from '@/lib/ai/chat';
import { applyEvent, startTurn, type LiveTurn } from '@/lib/ai/liveTurn';

export type ChatError = { message: string; retryable: boolean };

/**
 * Sends chat input to the streaming route and tracks the live turn.
 * When a turn ends, the page is refreshed so the stored messages replace the live copy;
 * a new thread navigates to its own URL (`threadHref`).
 */
export function useChatStream({
  bandId,
  section,
  threadId,
  lastRowId,
  threadHref,
  onRestoreText,
  onTurnEnd,
}: {
  bandId: string;
  section: ChatSectionId;
  threadId: string | null;
  lastRowId: string | null;
  threadHref: (id: string) => string;
  onRestoreText: (text: string) => void;
  // Replaces the default (navigate to a new thread, else refresh the page): for chats that
  // live in a side panel and reload their own messages. Gets the thread id (new or current).
  onTurnEnd?: (threadId: string | null) => void;
}) {
  const router = useRouter();
  const [live, setLive] = useState<LiveTurn | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [, startTransition] = useTransition();
  const abortRef = useRef<AbortController | null>(null);

  // Stop any request in flight when leaving the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (input: ChatInput) => {
      if (abortRef.current) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);
      setStreaming(true);
      setLive(startTurn(lastRowId, input.type === 'message' ? input.text : null));

      let newThreadId: string | null = null;
      const body: ChatRequestBody = { bandId, section, threadId, input };
      try {
        const response = await fetch(AI_CHAT_ROUTE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) throw new Error(String(response.status));

        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const { events, rest } = parseEventLines(buffer + value);
          buffer = rest;
          for (const event of events) {
            if (event.type === 'thread') newThreadId = event.threadId;
            else if (event.type === 'error') {
              setError({ message: event.message, retryable: event.retryable });
              if (event.restoreText) {
                onRestoreText(event.restoreText);
                setLive((t) => (t ? { ...t, userText: null } : t));
              }
            } else setLive((t) => (t ? applyEvent(t, event) : t));
          }
        }
      } catch {
        if (!controller.signal.aborted) setError({ message: AI_ERROR_COPY.interrupted, retryable: true });
      } finally {
        abortRef.current = null;
        setStreaming(false);
        startTransition(() => {
          if (onTurnEnd) {
            onTurnEnd(newThreadId ?? threadId);
            router.refresh(); // Tools may have changed what the page shows
          } else if (newThreadId && !threadId) router.push(threadHref(newThreadId));
          else router.refresh();
        });
      }
    },
    [bandId, section, threadId, lastRowId, threadHref, onRestoreText, onTurnEnd, router],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { live, streaming, error, send, stop, clearError: () => setError(null) };
}
