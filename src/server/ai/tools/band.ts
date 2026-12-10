import { z } from 'zod';
import { AI_CHAT_LIMITS, AI_CONTEXT_LIMITS, MANAGER_NOTE_KINDS, MANAGER_NOTE_LIMITS } from '@config/ai';
import { TOOL_DESCRIPTIONS, TOOL_FIELD_DESCRIPTIONS as F, TOOL_RESULT_TEXT } from '@config/ai_prompts';
import { MEDIA_KINDS } from '@config/media';
import { linkablePages } from '@/lib/ai/pages';
import { formatBytes } from '@/lib/format';
import type { PageLinkData } from '@/lib/ai/chat';
import { roleAtLeast } from '@/server/auth/access';
import { prisma } from '@/server/db/client';
import type { MediaKind } from '@/generated/prisma/client';
import { getProfileData } from '@/server/profile/queries';
import { defineTool } from './types';

// Tools for the band's own data (profile, media, notes) and app navigation.

const mediaKinds = MEDIA_KINDS as [MediaKind, ...MediaKind[]];

export const getProfileGapsTool = defineTool({
  name: 'get_profile_gaps',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.get_profile_gaps,
  schema: z.object({}),
  run: async (ctx) => {
    const { completeness } = await getProfileData(ctx.bandId);
    return {
      status: 'ok',
      data: {
        percent: completeness.percent,
        missing: completeness.checks.filter((c) => !c.done).map((c) => c.label),
        done: completeness.checks.filter((c) => c.done).map((c) => c.label),
      },
    };
  },
});

export const listMediaTool = defineTool({
  name: 'list_media',
  kind: 'read',
  description: TOOL_DESCRIPTIONS.list_media,
  schema: z.object({ kind: z.enum(mediaKinds).optional().describe(F.mediaKind) }),
  run: async (ctx, input) => {
    const assets = await prisma.mediaAsset.findMany({
      where: { bandId: ctx.bandId, status: 'ready', ...(input.kind ? { kind: input.kind } : {}) },
      orderBy: { createdAt: 'desc' },
      take: AI_CONTEXT_LIMITS.mediaItems,
    });
    return {
      status: 'ok',
      data: assets.map((a) => ({
        fileName: a.fileName,
        kind: a.kind,
        size: formatBytes(a.sizeBytes),
        caption: a.caption,
        tags: a.tags,
        inPressKit: a.inEpk,
        uploaded: a.createdAt.toISOString().slice(0, 10),
      })),
    };
  },
});

export const saveManagerNoteTool = defineTool({
  name: 'save_manager_note',
  kind: 'write',
  description: TOOL_DESCRIPTIONS.save_manager_note,
  schema: z.object({
    kind: z.enum(MANAGER_NOTE_KINDS).describe(F.noteKind),
    text: z.string().trim().min(1).max(MANAGER_NOTE_LIMITS.textMaxLength).describe(F.noteText),
  }),
  run: async (ctx, input) => {
    if (!roleAtLeast(ctx.role, 'member')) return { status: 'error', data: TOOL_RESULT_TEXT.notAllowed };
    const count = await prisma.managerNote.count({ where: { bandId: ctx.bandId } });
    if (count >= MANAGER_NOTE_LIMITS.maxNotes) return { status: 'error', data: TOOL_RESULT_TEXT.noteLimit };
    const note = await prisma.managerNote.create({
      data: { bandId: ctx.bandId, kind: input.kind, text: input.text, createdById: ctx.userId },
    });
    return { status: 'ok', data: { saved: true, id: note.id } };
  },
});

const pages = linkablePages();
const pageIds = pages.map((p) => p.id) as [string, ...string[]];

export const linkToPageTool = defineTool({
  name: 'link_to_page',
  kind: 'ui',
  description: TOOL_DESCRIPTIONS.link_to_page,
  schema: z.object({
    page: z.enum(pageIds).describe(F.pageId),
    label: z.string().trim().max(AI_CHAT_LIMITS.linkLabelMaxChars).optional().describe(F.linkLabel),
  }),
  run: async (_ctx, input) => {
    const page = pages.find((p) => p.id === input.page);
    if (!page) return { status: 'error', data: TOOL_RESULT_TEXT.invalidInput };
    const data: PageLinkData & { note: string } = {
      href: page.href,
      label: input.label || page.label,
      note: TOOL_RESULT_TEXT.linkShown,
    };
    return { status: 'ok', data };
  },
});
