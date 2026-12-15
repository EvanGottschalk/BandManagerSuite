'use server';

import { PROFILE_FORM_LIMITS } from '@config/band_profile';
import { AI_ERROR_COPY, VALIDATION_COPY } from '@config/copy';
import { bandVoice } from '@/lib/settings';
import { authorizeBand } from '@/server/auth/guard';
import { prisma } from '@/server/db/client';
import { aiErrorMessage } from './client';
import { generateBio, type BioLength, type BioMode, type BioResult } from './bio';
import { getBudgetStatus, recordUsage } from './usage';

const BIO_LIMITS: Record<BioLength, number> = {
  short: PROFILE_FORM_LIMITS.bioShortMaxLength,
  long: PROFILE_FORM_LIMITS.bioLongMaxLength,
};

/**
 * "Write my bio" / "Tighten my bio". Reads the band's *saved* profile and lineup;
 * `existing` is the bio text currently in the form (used when tightening).
 */
export async function generateBioAction(
  bandId: string,
  length: BioLength,
  mode: BioMode,
  existing: string,
): Promise<BioResult> {
  const access = await authorizeBand(bandId, 'member');
  if (!access) return { ok: false, error: VALIDATION_COPY.notAllowed };
  if (!(length in BIO_LIMITS) || (mode !== 'write' && mode !== 'tighten')) {
    return { ok: false, error: AI_ERROR_COPY.generic };
  }

  const draft = String(existing).trim().slice(0, BIO_LIMITS[length]);
  if (mode === 'tighten' && !draft) return { ok: false, error: AI_ERROR_COPY.emptyTighten };
  if ((await getBudgetStatus(bandId)).exhausted) return { ok: false, error: AI_ERROR_COPY.budgetExhausted };

  const band = await prisma.band.findUniqueOrThrow({
    where: { id: bandId },
    include: {
      profile: true,
      lineup: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { name: true, role: true } },
    },
  });
  const p = band.profile;

  try {
    const result = await generateBio(
      {
        name: band.name,
        tagline: p?.tagline ?? null,
        genres: p?.genres ?? [],
        location: p?.location ?? null,
        formedYear: p?.formedYear ?? null,
        influences: p?.influences ?? null,
        goals: p?.goals ?? null,
        bioShort: p?.bioShort ?? null,
        bioLong: p?.bioLong ?? null,
        members: band.lineup,
        voice: bandVoice(band.aiTone, band.aiVoiceNotes),
      },
      length,
      mode,
      draft,
      (model, usage) => recordUsage({ bandId, userId: access.user.id, task: 'bio', model, usage }),
    );
    // Keep the result within the field's limit so it can be saved as-is.
    return result.ok ? { ok: true, text: result.text.slice(0, BIO_LIMITS[length]) } : result;
  } catch (error) {
    return { ok: false, error: aiErrorMessage(error) };
  }
}
