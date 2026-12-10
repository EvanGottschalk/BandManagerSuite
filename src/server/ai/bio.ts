import { AI_FALLBACK_BETA, AI_FALLBACKS, AI_MODEL, AI_TASKS } from '@config/ai';
import {
  BAND_CONTEXT_LABELS,
  BIO_LENGTH_GUIDANCE,
  BIO_MODE_INSTRUCTIONS,
  BIO_SYSTEM_PROMPT,
} from '@config/ai_prompts';
import { AI_ERROR_COPY } from '@config/copy';
import { getAnthropic } from './client';
import { buildBandContext, type BandContextInput } from './context';
import type { TokenUsage } from './usage';

export type BioLength = keyof typeof BIO_LENGTH_GUIDANCE;
export type BioMode = keyof typeof BIO_MODE_INSTRUCTIONS;

export type BioResult = { ok: true; text: string } | { ok: false; error: string };

/** The user message for a bio request. Exported for tests. */
export function buildBioPrompt(band: BandContextInput, length: BioLength, mode: BioMode, existing: string): string {
  const parts = [
    BIO_MODE_INSTRUCTIONS[mode],
    BIO_LENGTH_GUIDANCE[length],
    // When writing fresh, the current bios are useful facts; when tightening, the bio under edit is enough.
    buildBandContext(band, { includeBios: mode === 'write' }),
  ];
  if (mode === 'tighten') parts.push(`## ${BAND_CONTEXT_LABELS.existingBio}\n${existing}`);
  return parts.join('\n\n');
}

/**
 * Writes or tightens a bio with Claude. Throws SDK errors; the caller maps them for the user.
 * `onUsage` receives the response's model and token usage (for the monthly budget).
 */
export async function generateBio(
  band: BandContextInput,
  length: BioLength,
  mode: BioMode,
  existing: string,
  onUsage?: (model: string, usage: TokenUsage) => Promise<void>,
): Promise<BioResult> {
  const response = await getAnthropic().beta.messages.create({
    model: AI_MODEL,
    max_tokens: AI_TASKS.bio.maxTokens,
    output_config: { effort: AI_TASKS.bio.effort },
    betas: [AI_FALLBACK_BETA],
    fallbacks: AI_FALLBACKS,
    system: BIO_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildBioPrompt(band, length, mode, existing) }],
  });
  await onUsage?.(response.model, response.usage);

  if (response.stop_reason === 'refusal') return { ok: false, error: AI_ERROR_COPY.refused };
  if (response.stop_reason === 'max_tokens') return { ok: false, error: AI_ERROR_COPY.truncated };

  const text = response.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('')
    .trim();
  return text ? { ok: true, text } : { ok: false, error: AI_ERROR_COPY.generic };
}
