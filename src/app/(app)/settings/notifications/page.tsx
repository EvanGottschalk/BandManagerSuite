import { NotificationsView } from '@/components/settings/NotificationsView';
import { getBandContext } from '@/server/auth/session';
import { loadNotificationSettings } from '@/server/settings/queries';

/** Settings → Notifications: this device's push, and what to be told about in this band. */
export default async function SettingsNotificationsPage() {
  const { band, user, activeMembership } = await getBandContext();
  const settings = await loadNotificationSettings(user, activeMembership);
  return <NotificationsView key={band.id} bandId={band.id} bandName={band.name} settings={settings} />;
}
