import type { ReactNode } from 'react';
import { SETTINGS_COPY } from '@config/copy';
import { SETTINGS_TABS } from '@config/settings';
import { PageHeader } from '@/components/sections/PageHeader';
import { SectionTabs } from '@/components/sections/SectionTabs';
import { sectionMetadata } from '@/lib/metadata';
import { getNavSection } from '@/lib/navigation';

export const metadata = sectionMetadata('settings');

/** Settings: header and tabs. Each tab is its own page. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  const section = getNavSection('settings');
  return (
    <>
      <PageHeader title={section.label} description={section.description} />
      <SectionTabs tabs={SETTINGS_TABS} label={SETTINGS_COPY.tabsLabel} />
      <div className="flex max-w-3xl flex-col gap-6">{children}</div>
    </>
  );
}
