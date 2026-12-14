import { prisma } from '@/server/db/client';
import { isOutreachEmailConfigured } from './email';

/** Whether emails can be sent from the app, and whether replies have somewhere to go. Server-only. */
export async function outreachSendSetup(bandId: string): Promise<{ emailOn: boolean; replyToSet: boolean }> {
  const profile = await prisma.bandProfile.findUnique({ where: { bandId }, select: { contactEmail: true } });
  return { emailOn: isOutreachEmailConfigured(), replyToSet: Boolean(profile?.contactEmail) };
}
