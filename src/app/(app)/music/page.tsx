import { CatalogView } from '@/components/music/CatalogView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { getCatalog, getSpotifyConnection } from '@/server/music/queries';

/** Music Manager → Catalog: releases and tracks. */
export default async function MusicCatalogPage() {
  const { band, activeMembership } = await getBandContext();
  const [catalog, spotify] = await Promise.all([getCatalog(band.id), getSpotifyConnection(band.id)]);

  return (
    <CatalogView
      key={band.id}
      bandId={band.id}
      releases={catalog.releases}
      looseTracks={catalog.looseTracks}
      spotifyLinked={spotify !== null}
      readOnly={!roleAtLeast(activeMembership.role, 'member')}
    />
  );
}
