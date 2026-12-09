import Anthropic from '@anthropic-ai/sdk';
import { AI_ERROR_COPY } from '@config/copy';

let client: Anthropic | undefined;

/**
 * Shared Anthropic client. Credentials come from the environment: ANTHROPIC_API_KEY
 * (production), or a local `ant auth login` profile during development.
 */
export function getAnthropic(): Anthropic {
  client ??= new Anthropic();
  return client;
}

const HTTP_OVERLOADED = 529;

/** Maps an SDK error to a message for the user. Logs the details on the server. */
export function aiErrorMessage(error: unknown): string {
  console.error('[ai]', error);
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return AI_ERROR_COPY.notConfigured;
  }
  if (error instanceof Anthropic.RateLimitError) return AI_ERROR_COPY.rateLimited;
  if (error instanceof Anthropic.APIError && error.status === HTTP_OVERLOADED) return AI_ERROR_COPY.rateLimited;
  if (error instanceof Anthropic.APIError) return AI_ERROR_COPY.generic;
  // Thrown before any request when no credentials can be found at all.
  if (error instanceof Anthropic.AnthropicError) return AI_ERROR_COPY.notConfigured;
  return AI_ERROR_COPY.generic;
}
