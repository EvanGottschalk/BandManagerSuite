import { PROFILE_TABS } from '@config/band_profile';
import { PROFILE_COPY } from '@config/copy';
import { SectionTabs } from '@/components/sections/SectionTabs';

/** Pill tabs for the Band Profile sub-pages. */
export function ProfileTabs() {
  return <SectionTabs tabs={PROFILE_TABS} label={PROFILE_COPY.tabsLabel} />;
}
