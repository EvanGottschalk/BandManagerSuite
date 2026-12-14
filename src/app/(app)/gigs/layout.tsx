import type { ReactNode } from 'react';
import { GIGS_COPY } from '@config/copy';
import { GIGS_TABS } from '@config/gigs';
import { PageHeader } from '@/components/sections/PageHeader';
import { SectionTabs } from '@/components/sections/SectionTabs';
import { sectionMetadata } from '@/lib/metadata';
import { getNavSection } from '@/lib/navigation';

export const metadata = sectionMetadata('gigs');

/** Gigs section: shared header and tabs (Shows, Calendar, Pipeline, Venues). */
export default function GigsLayout({ children }: { children: ReactNode }) {
  const section = getNavSection('gigs');
  return (
    <>
      <PageHeader title={section.label} description={section.description} />
      <SectionTabs tabs={GIGS_TABS} label={GIGS_COPY.tabsLabel} />
      {children}
    </>
  );
}
