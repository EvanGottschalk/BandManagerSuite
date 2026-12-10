import type { z } from 'zod';
import type { MembershipRole } from '@/generated/prisma/client';
import type { StoredToolResult } from '@/lib/ai/chat';

/**
 * read:  looks something up; runs right away.
 * ui:    changes nothing, only shows something in the chat (e.g. a link button); runs right away.
 * write: changes band data; runs only after the user confirms in the chat.
 */
export type ToolKind = 'read' | 'ui' | 'write';

export type ToolContext = { bandId: string; userId: string; role: MembershipRole };

export type ChatTool<S extends z.ZodType = z.ZodType> = {
  name: string;
  kind: ToolKind;
  description: string;
  schema: S;
  run: (ctx: ToolContext, input: z.infer<S>) => Promise<StoredToolResult>;
};

/** Helper that keeps each tool's input type tied to its schema. */
export function defineTool<S extends z.ZodType>(tool: ChatTool<S>): ChatTool<S> {
  return tool;
}
