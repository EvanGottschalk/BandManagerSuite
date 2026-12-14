import { BAND_MANAGER_SYSTEM_PROMPT, DIRECT_GUIDE_SYSTEM_PROMPT } from '@config/ai_prompts';
import type { ChatSectionId } from '@/lib/ai/chat';
import type { ToolName } from '../tools';
import type { ContextSlice } from './context';

/** A chat persona: its prompt, the band data it sees, and the tools it may use. */
export type Persona = {
  systemPrompt: string;
  slices: readonly ContextSlice[];
  tools: readonly ToolName[];
};

// The Social Media guide joins in Phase 7.
export const PERSONAS: Partial<Record<ChatSectionId, Persona>> = {
  band_manager: {
    systemPrompt: BAND_MANAGER_SYSTEM_PROMPT,
    slices: ['profile', 'media', 'catalog', 'gigs', 'finance', 'outreach', 'notes', 'app'],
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
      'search_contacts',
      'get_campaigns',
      'save_manager_note',
      'add_transaction',
      'create_gig',
      'link_to_page',
    ],
  },
  // Direct Promotion guide (side panel): teaches outreach and the page, and drafts emails for review.
  direct_promo: {
    systemPrompt: DIRECT_GUIDE_SYSTEM_PROMPT,
    slices: ['profile', 'catalog', 'gigs', 'outreach', 'notes', 'app'],
    tools: [
      'search_contacts',
      'get_campaigns',
      'get_campaign',
      'get_outreach_facts',
      'list_catalog',
      'get_gigs',
      'add_contact',
      'create_campaign',
      'add_to_campaign',
      'save_outreach_draft',
      'link_to_page',
    ],
  },
};
