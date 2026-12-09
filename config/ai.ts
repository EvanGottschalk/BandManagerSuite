// AI settings (Claude via the Anthropic API). Credentials: ANTHROPIC_API_KEY in .env.
// Prompt text lives in config/ai_prompts.ts.

// Model used for every AI feature unless a task overrides it.
export const AI_MODEL = 'claude-opus-5-5';

// Server-side refusal fallback: if the model declines, the API retries on a fallback model it picks.
export const AI_FALLBACK_BETA = 'server-side-fallback-2026-07-01';
export const AI_FALLBACKS = 'default';

// Per-task settings. `effort` trades depth for speed/cost: low | medium | high | xhigh | max.
export const AI_TASKS = {
  bio: { effort: 'medium', maxTokens: 16000 },
} as const;

// Characters of existing profile text the bio prompt includes per field (keeps prompts bounded).
export const AI_CONTEXT_FIELD_MAX_CHARS = 4000;
