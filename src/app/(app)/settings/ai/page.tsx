import { AiSettingsView } from '@/components/settings/AiSettingsView';
import { getBandContext } from '@/server/auth/session';
import { loadAiSettings } from '@/server/settings/queries';

/** Settings → AI: writing voice, monthly allowance, and usage. */
export default async function SettingsAiPage() {
  const { band, activeMembership } = await getBandContext();
  const settings = await loadAiSettings(band.id);
  return <AiSettingsView key={band.id} bandId={band.id} role={activeMembership.role} settings={settings} />;
}
