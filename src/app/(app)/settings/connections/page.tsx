import { ConnectionsOverviewView } from '@/components/settings/ConnectionsOverviewView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { loadConnections } from '@/server/settings/queries';

/** Settings → Connections: every linked platform in one list. */
export default async function SettingsConnectionsPage() {
  const { band, activeMembership } = await getBandContext();
  const overview = await loadConnections(band.id);
  return (
    <ConnectionsOverviewView key={band.id} bandId={band.id} readOnly={!roleAtLeast(activeMembership.role, 'member')} overview={overview} />
  );
}
