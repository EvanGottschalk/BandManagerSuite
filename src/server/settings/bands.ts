import { prisma } from '@/server/db/client';
import { getStorage } from '@/server/storage';

/**
 * Deletes a band and everything in it. Media files are removed from storage first (best effort:
 * a file that can't be deleted is logged and left behind); the database rows cascade.
 */
export async function deleteBandCompletely(bandId: string): Promise<void> {
  const storage = getStorage();
  if (storage) {
    const files = await prisma.mediaAsset.findMany({ where: { bandId }, select: { storageKey: true } });
    for (const file of files) {
      try {
        await storage.delete(file.storageKey);
      } catch (error) {
        console.error('[settings] could not delete a media file', file.storageKey, error);
      }
    }
  }
  await prisma.band.delete({ where: { id: bandId } });
}
