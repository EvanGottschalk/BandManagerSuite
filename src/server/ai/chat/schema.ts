import { z } from 'zod';
import { AI_CHAT_LIMITS, AI_CHAT_SECTIONS } from '@config/ai';
import type { ChatRequestBody } from '@/lib/ai/chat';

const id = () => z.string().min(1).max(AI_CHAT_LIMITS.idMaxChars);

/** Validates the chat route's JSON body. */
export const chatRequestSchema: z.ZodType<ChatRequestBody> = z.object({
  bandId: id(),
  section: z.enum(AI_CHAT_SECTIONS),
  threadId: id().nullable(),
  input: z.discriminatedUnion('type', [
    z.object({ type: z.literal('message'), text: z.string().trim().min(1).max(AI_CHAT_LIMITS.messageMaxChars) }),
    z.object({ type: z.literal('confirm'), decisions: z.record(id(), z.boolean()) }),
    z.object({ type: z.literal('retry') }),
  ]),
});
