import { BandSettingsView } from '@/components/settings/BandSettingsView';
import { getBandContext } from '@/server/auth/session';
import { isAppEmailConfigured } from '@/server/notify/email';
import { loadBandSettings } from '@/server/settings/queries';

/** Settings → Band & members. */
export default async function SettingsBandPage() {
  const { band, user, activeMembership } = await getBandContext();
  const data = await loadBandSettings(band.id);
  return (
    <BandSettingsView
      key={band.id}
      bandId={band.id}
      bandName={band.name}
      userId={user.id}
      role={activeMembership.role}
      members={data.members}
      invites={data.invites}
      emailOn={isAppEmailConfigured()}
    />
  );
}
