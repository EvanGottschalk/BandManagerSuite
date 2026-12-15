import { SOCIAL_CONNECTION_PARAMS } from '@config/social';
import { ConnectionsView } from '@/components/social/ConnectionsView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listSocialConnections } from '@/server/social/connections';
import { readPendingPages } from '@/server/social/pages';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Social Media Promotion → Connections. */
export default async function SocialConnectionsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, user, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const connected = one(params[SOCIAL_CONNECTION_PARAMS.connected]) ?? null;
  const error = one(params[SOCIAL_CONNECTION_PARAMS.error]) ?? null;
  const pick = one(params[SOCIAL_CONNECTION_PARAMS.pick]) === 'facebook';
  const [connections, pending] = await Promise.all([
    listSocialConnections(band.id),
    pick && !readOnly ? readPendingPages(band.id, user.id) : Promise.resolve(null),
  ]);

  return (
    <ConnectionsView
      key={`${connected}-${error}-${pick}`}
      bandId={band.id}
      readOnly={readOnly}
      connections={connections}
      connected={connected}
      error={error}
      pages={pick ? (pending?.pages.map((p) => ({ id: p.id, name: p.name })) ?? []) : null}
    />
  );
}
