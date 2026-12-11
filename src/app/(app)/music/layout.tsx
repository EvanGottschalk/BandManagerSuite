import type { ReactNode } from 'react';
import { MUSIC_COPY } from '@config/copy';
import { MUSIC_TABS } from '@config/music';
import { PageHeader } from '@/components/sections/PageHeader';
import { SectionTabs } from '@/components/sections/SectionTabs';
import { sectionMetadata } from '@/lib/metadata';
import { getNavSection } from '@/lib/navigation';

export const metadata = sectionMetadata('music');

/** Music Manager section: shared header and tabs (Catalog, Stats, Import, Spotify). */
export default function MusicLayout({ children }: { children: ReactNode }) {
  const section = getNavSection('music');
  return (
    <>
      <PageHeader title={section.label} description={section.description} />
      <SectionTabs tabs={MUSIC_TABS} label={MUSIC_COPY.tabsLabel} />
      {children}
    </>
  );
}
