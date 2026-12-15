import type { BetaToolUnion } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { z } from 'zod';
import { TOOL_RESULT_TEXT } from '@config/ai_prompts';
import type { StoredToolResult } from '@/lib/ai/chat';
import { getProfileGapsTool, linkToPageTool, listMediaTool, saveManagerNoteTool } from './band';
import { addTransactionTool, getFinancialSummaryTool, runProjectionTool } from './finance';
import { createGigTool, draftBookingPitchTool, getGigPerformanceTool, getGigsTool } from './gigs';
import { compareTracksTool, getTrackStatsTool, listCatalogTool } from './music';
import {
  addContactTool,
  addToCampaignTool,
  createCampaignTool,
  getCampaignTool,
  getCampaignsTool,
  getOutreachFactsTool,
  saveOutreachDraftTool,
  searchContactsTool,
} from './outreach';
import { getPostFactsTool, getSocialPostsTool, getSocialStatsTool, saveSocialPostsTool } from './social';
import type { ChatTool, ToolContext } from './types';

/** Every tool the chat personas can use. Personas pick theirs by name (src/server/ai/chat/personas.ts). */
export const TOOL_REGISTRY: readonly ChatTool[] = [
  getProfileGapsTool,
  listMediaTool,
  saveManagerNoteTool,
  linkToPageTool,
  listCatalogTool,
  getTrackStatsTool,
  compareTracksTool,
  getFinancialSummaryTool,
  runProjectionTool,
  addTransactionTool,
  getGigsTool,
  getGigPerformanceTool,
  createGigTool,
  draftBookingPitchTool,
  searchContactsTool,
  getCampaignsTool,
  getCampaignTool,
  getOutreachFactsTool,
  addContactTool,
  createCampaignTool,
  addToCampaignTool,
  saveOutreachDraftTool,
  getSocialPostsTool,
  getSocialStatsTool,
  getPostFactsTool,
  saveSocialPostsTool,
] as ChatTool[];

export type ToolName =
  | 'get_profile_gaps'
  | 'list_media'
  | 'save_manager_note'
  | 'link_to_page'
  | 'list_catalog'
  | 'get_track_stats'
  | 'compare_tracks'
  | 'get_financial_summary'
  | 'run_projection'
  | 'add_transaction'
  | 'get_gigs'
  | 'get_gig_performance'
  | 'create_gig'
  | 'draft_booking_pitch'
  | 'search_contacts'
  | 'get_campaigns'
  | 'get_campaign'
  | 'get_outreach_facts'
  | 'add_contact'
  | 'create_campaign'
  | 'add_to_campaign'
  | 'save_outreach_draft'
  | 'get_social_posts'
  | 'get_social_stats'
  | 'get_post_facts'
  | 'save_social_posts';

export function getTool(name: string): ChatTool | undefined {
  return TOOL_REGISTRY.find((t) => t.name === name);
}

/** The tool's input schema as JSON Schema, in the shape the Messages API expects. */
export function inputSchemaFor(tool: ChatTool): { type: 'object'; [key: string]: unknown } {
  const schema = { ...(z.toJSONSchema(tool.schema) as Record<string, unknown>) };
  delete schema.$schema; // The API doesn't need the dialect marker.
  return { ...schema, type: 'object' };
}

/** API tool definitions for a set of tool names. */
export function apiToolsFor(names: readonly ToolName[]): BetaToolUnion[] {
  return names.flatMap((name) => {
    const tool = getTool(name);
    return tool ? [{ name: tool.name, description: tool.description, input_schema: inputSchemaFor(tool) }] : [];
  });
}

/** True when the tool changes band data and must wait for the user's confirmation. */
export function needsConfirmation(name: string): boolean {
  return getTool(name)?.kind === 'write';
}

/**
 * Validates the model's input against the tool's schema, then runs it.
 * Never throws: failures come back as an error result the model can read.
 */
export async function executeTool(name: string, input: unknown, ctx: ToolContext): Promise<StoredToolResult> {
  const tool = getTool(name);
  if (!tool) return { status: 'error', data: TOOL_RESULT_TEXT.unknownTool };
  const parsed = tool.schema.safeParse(input);
  if (!parsed.success) {
    return { status: 'error', data: { message: TOOL_RESULT_TEXT.invalidInput, issues: parsed.error.issues } };
  }
  try {
    return await tool.run(ctx, parsed.data);
  } catch (error) {
    console.error(`[ai] tool ${name} failed`, error);
    return { status: 'error', data: TOOL_RESULT_TEXT.failed };
  }
}
