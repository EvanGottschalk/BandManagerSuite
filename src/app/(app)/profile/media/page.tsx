import { MediaLibrary } from '@/components/media/MediaLibrary';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listMedia } from '@/server/profile/queries';
import { getStorage } from '@/server/storage';

/** Band Profile → Media: the media library. */
export default async function ProfileMediaPage() {
  const { band, activeMembership } = await getBandContext();
  const items = await listMedia(band.id);

  return (
    <MediaLibrary
      key={band.id}
      bandId={band.id}
      items={items}
      readOnly={!roleAtLeast(activeMembership.role, 'member')}
      storageReady={getStorage() !== null}
    />
  );
}
