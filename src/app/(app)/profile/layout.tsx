import type { ReactNode } from 'react';
import { ProfileTabs } from '@/components/profile/ProfileTabs';
import { PageHeader } from '@/components/sections/PageHeader';
import { sectionMetadata } from '@/lib/metadata';
import { getNavSection } from '@/lib/navigation';

export const metadata = sectionMetadata('profile');

/** Band Profile section: shared header and tabs (Details, Members, Media). */
export default function ProfileLayout({ children }: { children: ReactNode }) {
  const section = getNavSection('profile');
  return (
    <>
      <PageHeader title={section.label} description={section.description} />
      <ProfileTabs />
      {children}
    </>
  );
}
