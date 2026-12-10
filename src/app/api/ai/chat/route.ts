import { AI_CHAT_STREAM_HEADERS } from '@config/ai';
import { AI_ERROR_COPY } from '@config/copy';
import type { ChatStreamEvent } from '@/lib/ai/chat';
import { BandAccessError, requireBandAccess } from '@/server/auth/access';
import { getCurrentUser } from '@/server/auth/session';
import { runChat } from '@/server/ai/chat/run';
import { chatRequestSchema } from '@/server/ai/chat/schema';

// Must be a literal for Next.js; mirrors AI_CHAT_MAX_DURATION_SECONDS in config/ai.ts.
export const maxDuration = 300;

const HTTP = { badRequest: 400, unauthorized: 401, forbidden: 403 } as const;

/**
 * Streams one chat turn as newline-delimited JSON events (see src/lib/ai/chat.ts).
 * Body: { bandId, section, threadId, input }. Members and owners only.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: HTTP.unauthorized });

  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: HTTP.badRequest });
  const body = parsed.data;

  let role;
  try {
    role = (await requireBandAccess(user.id, body.bandId, 'member')).role;
  } catch (error) {
    if (error instanceof BandAccessError) return new Response(null, { status: HTTP.forbidden });
    throw error;
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The client went away; runChat stops via the aborted signal.
        }
      };
      try {
        for await (const event of runChat({
          bandId: body.bandId,
          userId: user.id,
          role,
          section: body.section,
          threadId: body.threadId,
          input: body.input,
          signal: request.signal,
        })) {
          send(event);
        }
      } catch (error) {
        console.error('[ai] chat failed', error);
        send({ type: 'error', message: AI_ERROR_COPY.generic, retryable: true });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });

  return new Response(stream, { headers: AI_CHAT_STREAM_HEADERS });
}
