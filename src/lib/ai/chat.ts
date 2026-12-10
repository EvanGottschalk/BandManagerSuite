// Shapes shared by the chat API route (server) and the ChatPanel (client).
// No server imports here: the client bundle uses this file.
import type { AI_CHAT_SECTIONS } from '@config/ai';

export type ChatSectionId = (typeof AI_CHAT_SECTIONS)[number];

/**
 * A tool call's state. `pending` = waiting for the user to confirm; `running` = executing
 * (only seen while streaming, never stored).
 */
export type ChatToolStatus = 'pending' | 'running' | 'ok' | 'error' | 'declined' | 'skipped';

export type ChatPart =
  | { type: 'text'; text: string }
  | { type: 'tool'; id: string; name: string; input: unknown; status: ChatToolStatus; data?: unknown };

/** One bubble in the conversation. An assistant item can span several API messages (tool rounds). */
export type ChatItem =
  | { kind: 'user'; id: string; text: string }
  | { kind: 'assistant'; id: string; parts: ChatPart[] };

/** What the user sends: a new message, decisions on tools awaiting confirmation, or a retry after an error. */
export type ChatInput =
  | { type: 'message'; text: string }
  | { type: 'confirm'; decisions: Record<string, boolean> }
  | { type: 'retry' };

export type ChatRequestBody = {
  bandId: string;
  section: ChatSectionId;
  threadId: string | null;
  input: ChatInput;
};

/** Events streamed back, one JSON object per line. */
export type ChatStreamEvent =
  | { type: 'thread'; threadId: string }
  | { type: 'text'; text: string }
  | { type: 'tool_start'; id: string; name: string }
  | { type: 'tool_input'; id: string; name: string; input: unknown; status: ChatToolStatus }
  | { type: 'tool_result'; id: string; status: ChatToolStatus; data: unknown }
  | { type: 'error'; message: string; restoreText?: string; retryable: boolean }
  | { type: 'done' };

/** Stored in each tool_result block (as JSON text), and read back for the UI. */
export type StoredToolResult = { status: Exclude<ChatToolStatus, 'pending' | 'running'>; data: unknown };

/** The link_to_page tool's result data. */
export type PageLinkData = { href: string; label: string };

/** Splits a newline-delimited JSON stream into events. Returns events and the unparsed remainder. */
export function parseEventLines(buffer: string): { events: ChatStreamEvent[]; rest: string } {
  const lines = buffer.split('\n');
  const rest = lines.pop() ?? '';
  const events: ChatStreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line) as ChatStreamEvent);
    } catch {
      // Ignore a malformed line rather than breaking the whole stream.
    }
  }
  return { events, rest };
}
