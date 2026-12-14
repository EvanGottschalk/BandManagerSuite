import { BAND_MANAGER_SYSTEM_PROMPT } from '@config/ai_prompts';
import type { ChatSectionId } from '@/lib/ai/chat';
import type { ToolName } from '../tools';
import type { ContextSlice } from './context';

/** A chat persona: its prompt, the band data it sees, and the tools it may use. */
export type Persona = {
  systemPrompt: string;
  slices: readonly ContextSlice[];
  tools: readonly ToolName[];
};

// Direct Promotion and Social Media guides join in Phases 6 and 7.
export const PERSONAS: Partial<Record<ChatSectionId, Persona>> = {
  band_manager: {
    systemPrompt: BAND_MANAGER_SYSTEM_PROMPT,
    slices: ['profile', 'media', 'catalog', 'gigs', 'finance', 'notes', 'app'],
    tools: [
      'get_profile_gaps',
      'list_media',
      'list_catalog',
      'get_track_stats',
      'compare_tracks',
      'get_gigs',
      'get_gig_performance',
      'draft_booking_pitch',
      'get_financial_summary',
      'run_projection',
      'save_manager_note',
      'add_transaction',
      'create_gig',
      'link_to_page',
    ],
  },
};
