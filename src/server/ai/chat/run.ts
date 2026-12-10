import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessage, BetaTextBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import {
  AI_CACHE_CONTROL,
  AI_CHAT_LIMITS,
  AI_FALLBACK_BETA,
  AI_FALLBACKS,
  AI_MODEL,
  AI_TASKS,
} from '@config/ai';
import { TOOL_RESULT_TEXT } from '@config/ai_prompts';
import { AI_ERROR_COPY } from '@config/copy';
import type { ChatInput, ChatSectionId, ChatStreamEvent, StoredToolResult } from '@/lib/ai/chat';
import type { MembershipRole, Prisma } from '@/generated/prisma/client';
import { prisma } from '@/server/db/client';
import { aiErrorMessage, getAnthropic } from '../client';
import { apiToolsFor, executeTool, needsConfirmation } from '../tools';
import type { ToolContext } from '../tools/types';
import { getBudgetStatus, recordUsage } from '../usage';
import { loadChatContext, renderChatContext } from './context';
import {
  pendingToolUses,
  stripForStorage,
  toApiMessages,
  toolResultBlock,
  userText,
  type StoredBlock,
  type StoredRow,
} from './history';
import { PERSONAS } from './personas';

export type RunChatOptions = {
  bandId: string;
  userId: string;
  role: MembershipRole;
  section: ChatSectionId;
  threadId: string | null;
  input: ChatInput;
  signal: AbortSignal;
};

/** Title for a new thread: the first message, on one line, cut to the configured length. */
export function threadTitle(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  const max = AI_CHAT_LIMITS.titleMaxChars;
  return oneLine.length > max ? `${oneLine.slice(0, max - 1).trimEnd()}…` : oneLine;
}

const errorEvent = (message: string, extra: Partial<Extract<ChatStreamEvent, { type: 'error' }>> = {}): ChatStreamEvent => ({
  type: 'error',
  message,
  retryable: false,
  ...extra,
});

/**
 * Runs one chat turn and yields stream events. Steps:
 * 1. Checks the budget, loads (or creates) the thread, and stores the user's input.
 * 2. Calls Claude in a loop: streams text, runs read/ui tools, and stops to ask the user
 *    before any write tool. Every API message is stored as it completes.
 * Access must already be checked by the caller (member role or higher).
 */
export async function* runChat(opts: RunChatOptions): AsyncGenerator<ChatStreamEvent> {
  const persona = PERSONAS[opts.section];
  if (!persona) {
    yield errorEvent(AI_ERROR_COPY.generic);
    return;
  }
  if ((await getBudgetStatus(opts.bandId)).exhausted) {
    yield errorEvent(AI_ERROR_COPY.budgetExhausted);
    return;
  }

  // --- Thread ----------------------------------------------------------------
  let threadId = opts.threadId;
  let createdThread = false;
  if (threadId) {
    const thread = await prisma.chatThread.findFirst({
      where: { id: threadId, bandId: opts.bandId, section: opts.section },
      select: { id: true },
    });
    if (!thread) {
      yield errorEvent(AI_ERROR_COPY.threadNotFound);
      return;
    }
  } else {
    if (opts.input.type !== 'message') {
      yield errorEvent(AI_ERROR_COPY.nothingToConfirm);
      return;
    }
    const thread = await prisma.chatThread.create({
      data: {
        bandId: opts.bandId,
        section: opts.section,
        title: threadTitle(opts.input.text),
        createdById: opts.userId,
      },
    });
    threadId = thread.id;
    createdThread = true;
  }

  const rows: StoredRow[] = (
    await prisma.chatMessage.findMany({ where: { threadId }, orderBy: { createdAt: 'asc' } })
  ).map((r) => ({ id: r.id, role: r.role, content: r.content }));
  const createdRowIds: string[] = [];
  const toolCtx: ToolContext = { bandId: opts.bandId, userId: opts.userId, role: opts.role };

  const store = async (role: 'user' | 'assistant', content: StoredBlock[]) => {
    const row = await prisma.chatMessage.create({
      data: { threadId: threadId!, role, content: content as Prisma.InputJsonValue },
    });
    rows.push({ id: row.id, role, content });
    createdRowIds.push(row.id);
  };

  // --- Input -----------------------------------------------------------------
  const pending = pendingToolUses(rows);
  if (opts.input.type === 'message') {
    // A new message while tools wait for confirmation: those tools are skipped.
    const skipped = pending.map((t) =>
      toolResultBlock(t.id, {
        status: needsConfirmation(t.name) ? 'skipped' : 'error',
        data: TOOL_RESULT_TEXT.skipped,
      }),
    );
    await store('user', [...skipped, { type: 'text', text: opts.input.text }]);
  } else if (opts.input.type === 'confirm') {
    const decisions = opts.input.decisions;
    const waiting = pending.filter((t) => needsConfirmation(t.name));
    if (waiting.length === 0 || waiting.some((t) => typeof decisions[t.id] !== 'boolean')) {
      yield errorEvent(AI_ERROR_COPY.nothingToConfirm);
      return;
    }
    const results: StoredBlock[] = [];
    for (const tool of pending) {
      const result: StoredToolResult =
        needsConfirmation(tool.name) && !decisions[tool.id]
          ? { status: 'declined', data: TOOL_RESULT_TEXT.declined }
          : await executeTool(tool.name, tool.input, toolCtx);
      results.push(toolResultBlock(tool.id, result));
      yield { type: 'tool_result', id: tool.id, status: result.status, data: result.data };
    }
    await store('user', results);
  } else if (rows.at(-1)?.role !== 'user') {
    // Retry only makes sense when the last message is still waiting for a reply.
    yield errorEvent(AI_ERROR_COPY.nothingToConfirm);
    return;
  }
  await prisma.chatThread.update({ where: { id: threadId }, data: { updatedAt: new Date() } });

  // --- Model loop ------------------------------------------------------------
  const contextText = renderChatContext(await loadChatContext(opts.bandId), persona.slices);
  const system: BetaTextBlockParam[] = [
    { type: 'text', text: persona.systemPrompt, cache_control: AI_CACHE_CONTROL },
    { type: 'text', text: contextText },
  ];
  const tools = apiToolsFor(persona.tools);
  const task = AI_TASKS.chat;
  let deleted = false;

  try {
    for (let round = 0; round < AI_CHAT_LIMITS.maxToolRounds; round++) {
      const lastRound = round === AI_CHAT_LIMITS.maxToolRounds - 1;
      const stream = getAnthropic().beta.messages.stream(
        {
          model: AI_MODEL,
          max_tokens: task.maxTokens,
          output_config: { effort: task.effort },
          betas: [AI_FALLBACK_BETA],
          fallbacks: AI_FALLBACKS,
          cache_control: AI_CACHE_CONTROL,
          system,
          tools,
          // On the last allowed round the model must answer in text.
          ...(lastRound ? { tool_choice: { type: 'none' as const } } : {}),
          messages: toApiMessages(rows, AI_CHAT_LIMITS.historyMaxChars),
        },
        { signal: opts.signal },
      );

      let streamedText = '';
      let message: BetaMessage;
      try {
        for await (const event of stream) {
          if (event.type === 'content_block_start' && event.content_block.type === 'tool_use') {
            yield { type: 'tool_start', id: event.content_block.id, name: event.content_block.name };
          } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            streamedText += event.delta.text;
            yield { type: 'text', text: event.delta.text };
          }
        }
        message = await stream.finalMessage();
      } catch (error) {
        // The user pressed Stop or closed the page: keep what was written so far.
        if (opts.signal.aborted && streamedText) await store('assistant', [{ type: 'text', text: streamedText }]);
        throw error;
      }

      await recordUsage({
        bandId: opts.bandId,
        userId: opts.userId,
        task: 'chat',
        model: message.model,
        usage: message.usage,
      });

      if (message.stop_reason === 'refusal') {
        // Undo this turn so the conversation can continue, and give the user their text back.
        const firstNew = rows.find((r) => r.id === createdRowIds[0]);
        const restoreText = opts.input.type === 'message' && firstNew ? userText(firstNew.content) : undefined;
        await prisma.chatMessage.deleteMany({ where: { id: { in: createdRowIds } } });
        if (createdThread) {
          await prisma.chatThread.delete({ where: { id: threadId } });
          deleted = true;
        }
        yield errorEvent(AI_ERROR_COPY.refused, { restoreText });
        return;
      }

      let blocks = stripForStorage(message.content);
      const truncated = message.stop_reason === 'max_tokens';
      // A tool call cut off by max_tokens may have incomplete input: never run it.
      if (truncated) blocks = blocks.filter((b) => b.type !== 'tool_use');
      if (blocks.length) await store('assistant', blocks);
      if (truncated) {
        yield errorEvent(AI_ERROR_COPY.truncated);
        return;
      }

      const toolUses = blocks.flatMap((b) => (b.type === 'tool_use' ? [b] : []));
      for (const t of toolUses) {
        yield {
          type: 'tool_input',
          id: t.id,
          name: t.name,
          input: t.input,
          status: needsConfirmation(t.name) ? 'pending' : 'running',
        };
      }
      if (toolUses.length === 0) break;

      // Write tools wait for the user. Nothing in this round runs until they decide.
      if (toolUses.some((t) => needsConfirmation(t.name))) break;

      const results: StoredBlock[] = [];
      for (const t of toolUses) {
        const result = await executeTool(t.name, t.input, toolCtx);
        results.push(toolResultBlock(t.id, result));
        yield { type: 'tool_result', id: t.id, status: result.status, data: result.data };
      }
      await store('user', results);
    }
  } catch (error) {
    if (opts.signal.aborted || error instanceof Anthropic.APIUserAbortError) return;
    yield errorEvent(aiErrorMessage(error), { retryable: true });
  } finally {
    // A new thread's id is sent last, so the client only navigates to threads that exist.
    if (createdThread && !deleted && !opts.signal.aborted) yield { type: 'thread', threadId: threadId! };
  }
  yield { type: 'done' };
}
