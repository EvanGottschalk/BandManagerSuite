import { SPOTIFY_COPY } from '@config/copy';
import { SpotifyPanel } from '@/components/music/SpotifyPanel';
import { formatDateTime } from '@/lib/format';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { isSpotifyConfigured } from '@/server/integrations/spotify/client';
import { getSpotifyConnection } from '@/server/music/queries';

// "Sync now" runs the catalog sync inside this page's server action; allow it time.
export const maxDuration = 300;

/** Music Manager → Spotify: link the band's Spotify artist and sync the catalog. */
export default async function MusicSpotifyPage() {
  const { band, activeMembership } = await getBandContext();
  const connection = await getSpotifyConnection(band.id);

  return (
    <SpotifyPanel
      key={band.id}
      bandId={band.id}
      configured={isSpotifyConfigured()}
      readOnly={!roleAtLeast(activeMembership.role, 'member')}
      connection={
        connection && {
          name: connection.accountName,
          url: connection.accountUrl,
          imageUrl: connection.imageUrl,
          lastSynced: connection.lastSyncedAt
            ? SPOTIFY_COPY.lastSynced(formatDateTime(connection.lastSyncedAt))
            : SPOTIFY_COPY.neverSynced,
          failed:
            connection.lastSyncOk === false
              ? (SPOTIFY_COPY.errors[connection.lastSyncDetail as keyof typeof SPOTIFY_COPY.errors] ??
                SPOTIFY_COPY.errors.failed)
              : null,
        }
      }
    />
  );
}
