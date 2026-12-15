import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { SIDEBAR_COOKIE_NAME } from '@config/ui_config';
import { WelcomeTour } from '@/components/onboarding/WelcomeTour';
import { AppShell } from '@/components/shell/AppShell';
import { getBandContext } from '@/server/auth/session';
import { getProfileData } from '@/server/profile/queries';
import { loadTourChecklist } from '@/server/settings/queries';
import { getThemePreference } from '@/server/theme/preference';

/** Every section lives under this layout: requires sign-in and a band (else redirects). */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, memberships, band } = await getBandContext();
  const themePreference = await getThemePreference();
  const sidebarCollapsed = (await cookies()).get(SIDEBAR_COOKIE_NAME)?.value === String(true);
  // The welcome tour shows until it's finished or skipped (Settings → Account shows it again).
  const checklist = user.tourSeenAt
    ? null
    : await loadTourChecklist(band.id, (await getProfileData(band.id)).completeness.percent);

  return (
    <AppShell
      user={{ name: user.name, email: user.email }}
      bands={memberships.map((m) => ({ id: m.band.id, name: m.band.name, role: m.role }))}
      activeBandId={band.id}
      themePreference={themePreference}
      sidebarCollapsed={sidebarCollapsed}
    >
      {children}
      {checklist && <WelcomeTour key={band.id} checklist={checklist} />}
    </AppShell>
  );
}
