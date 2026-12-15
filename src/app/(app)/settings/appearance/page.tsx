import { AppearanceView } from '@/components/settings/AppearanceView';
import { getThemePreference } from '@/server/theme/preference';

/** Settings → Appearance & app. */
export default async function SettingsAppearancePage() {
  return <AppearanceView initialTheme={await getThemePreference()} />;
}
