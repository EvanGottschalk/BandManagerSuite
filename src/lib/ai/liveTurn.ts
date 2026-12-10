import type { ChatItem, ChatPart, ChatStreamEvent, ChatToolStatus } from './chat';

/**
 * The turn being streamed, shown after the stored messages until the page reloads them.
 * `baseRowId` is the last stored message id when the turn started: once the server's last
 * id differs, the stored copy has arrived and the live turn is hidden.
 */
export type LiveTurn = {
  baseRowId: string | null;
  userText: string | null;
  parts: ChatPart[];
  // Results for tool calls that were already stored (e.g. confirmed write tools).
  resolved: Record<string, { status: ChatToolStatus; data: unknown }>;
};

// Item ids for the live turn's bubbles (stored items use database ids).
export const LIVE_USER_ID = 'live-user';
export const LIVE_ASSISTANT_ID = 'live-assistant';

export function startTurn(baseRowId: string | null, userText: string | null): LiveTurn {
  return { baseRowId, userText, parts: [], resolved: {} };
}

/** Applies one stream event to the live turn (pure). */
export function applyEvent(turn: LiveTurn, event: ChatStreamEvent): LiveTurn {
  switch (event.type) {
    case 'text': {
      const last = turn.parts.at(-1);
      const parts =
        last?.type === 'text'
          ? [...turn.parts.slice(0, -1), { ...last, text: last.text + event.text }]
          : [...turn.parts, { type: 'text' as const, text: event.text }];
      return { ...turn, parts };
    }
    case 'tool_input':
      return {
        ...turn,
        parts: [...turn.parts, { type: 'tool', id: event.id, name: event.name, input: event.input, status: event.status }],
      };
    case 'tool_result': {
      const inLive = turn.parts.some((p) => p.type === 'tool' && p.id === event.id);
      if (!inLive) return { ...turn, resolved: { ...turn.resolved, [event.id]: { status: event.status, data: event.data } } };
      return {
        ...turn,
        parts: turn.parts.map((p) =>
          p.type === 'tool' && p.id === event.id ? { ...p, status: event.status, data: event.data } : p,
        ),
      };
    }
    default:
      return turn;
  }
}

/** Stored items plus the live turn (when it hasn't been stored yet), with resolved tool results applied. */
export function mergeItems(stored: ChatItem[], lastRowId: string | null, live: LiveTurn | null): ChatItem[] {
  if (!live || live.baseRowId !== lastRowId) return stored;
  const items = stored.map((item): ChatItem =>
    item.kind === 'assistant'
      ? {
          ...item,
          parts: item.parts.map((p) => {
            const r = p.type === 'tool' ? live.resolved[p.id] : undefined;
            return r && p.type === 'tool' ? { ...p, status: r.status, data: r.data } : p;
          }),
        }
      : item,
  );
  if (live.userText) items.push({ kind: 'user', id: LIVE_USER_ID, text: live.userText });
  if (live.parts.length) items.push({ kind: 'assistant', id: LIVE_ASSISTANT_ID, parts: live.parts });
  return items;
}

/** Tool calls waiting for confirmation: pending tools in the final assistant bubble. */
export function pendingTools(items: ChatItem[]): Extract<ChatPart, { type: 'tool' }>[] {
  const last = items.at(-1);
  if (last?.kind !== 'assistant') return [];
  return last.parts.flatMap((p) => (p.type === 'tool' && p.status === 'pending' ? [p] : []));
}
