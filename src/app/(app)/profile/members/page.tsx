import { MembersManager } from '@/components/profile/MembersManager';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { getProfileData } from '@/server/profile/queries';

/** Band Profile → Members: the band's lineup. */
export default async function ProfileMembersPage() {
  const { band, activeMembership } = await getBandContext();
  const { lineup } = await getProfileData(band.id);

  return (
    <MembersManager
      key={band.id}
      bandId={band.id}
      members={lineup.map(({ id, name, role, bio }) => ({ id, name, role, bio }))}
      readOnly={!roleAtLeast(activeMembership.role, 'member')}
    />
  );
}
