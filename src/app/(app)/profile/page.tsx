import { EPK_ROUTE_PREFIX, LINK_PLATFORMS } from '@config/band_profile';
import { CompletenessMeter } from '@/components/profile/CompletenessMeter';
import { EpkCard } from '@/components/profile/EpkCard';
import { ProfileForm } from '@/components/profile/ProfileForm';
import { joinGenres } from '@/lib/genres';
import { linkFieldName } from '@/lib/profile/links';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { getProfileData } from '@/server/profile/queries';
import type { ProfileFormValues } from '@/server/profile/schema';

/** Band Profile → Details: the profile form, completeness meter, and EPK publishing. */
export default async function ProfileDetailsPage() {
  const { band, activeMembership } = await getBandContext();
  const { profile, links, completeness } = await getProfileData(band.id);
  const role = activeMembership.role;

  const initialValues: ProfileFormValues = {
    name: band.name,
    tagline: profile?.tagline ?? '',
    location: profile?.location ?? '',
    formedYear: profile?.formedYear ? String(profile.formedYear) : '',
    genres: joinGenres(profile?.genres ?? []),
    bioShort: profile?.bioShort ?? '',
    bioLong: profile?.bioLong ?? '',
    influences: profile?.influences ?? '',
    goals: profile?.goals ?? '',
    contactEmail: profile?.contactEmail ?? '',
    ...Object.fromEntries(LINK_PLATFORMS.map((p) => [linkFieldName(p.id), links[p.id] ?? ''])),
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="order-2 lg:order-1">
        {/* Remount when the active band changes, so the bio fields' local state starts fresh. */}
        <ProfileForm
          key={band.id}
          bandId={band.id}
          initialValues={initialValues}
          readOnly={!roleAtLeast(role, 'member')}
        />
      </div>
      <aside className="order-1 flex flex-col gap-6 lg:sticky lg:top-6 lg:order-2">
        <CompletenessMeter result={completeness} />
        <EpkCard
          bandId={band.id}
          epkPath={`${EPK_ROUTE_PREFIX}/${band.slug}`}
          published={profile?.epkPublished ?? false}
          canPublish={roleAtLeast(role, 'owner')}
        />
      </aside>
    </div>
  );
}
