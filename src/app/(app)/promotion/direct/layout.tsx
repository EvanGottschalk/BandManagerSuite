import type { ReactNode } from 'react';
import { DIRECT_GUIDE_STARTER_PROMPTS } from '@config/ai_prompts';
import { GUIDE_COPY, OUTREACH_COPY } from '@config/copy';
import { DIRECT_TABS } from '@config/outreach';
import { GuideDock, GuideProvider, GuideToggle, type GuideConfig } from '@/components/chat/GuidePanel';
import { PageHeader } from '@/components/sections/PageHeader';
import { SectionTabs } from '@/components/sections/SectionTabs';
import { sectionMetadata } from '@/lib/metadata';
import { getNavSection } from '@/lib/navigation';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';

export const metadata = sectionMetadata('direct');

const GUIDE: GuideConfig = {
  section: 'direct_promo',
  copy: {
    open: GUIDE_COPY.open,
    close: GUIDE_COPY.close,
    title: GUIDE_COPY.title,
    newChat: GUIDE_COPY.newChat,
    history: GUIDE_COPY.history,
    loading: GUIDE_COPY.loading,
    placeholder: GUIDE_COPY.placeholder,
  },
  empty: {
    title: GUIDE_COPY.emptyTitle,
    body: GUIDE_COPY.emptyBody,
    starterHeading: GUIDE_COPY.starterHeading,
    starters: [...DIRECT_GUIDE_STARTER_PROMPTS],
  },
};

/** Direct Promotion: header, tabs (Campaigns, Contacts, Follow-ups), and the guide chat panel. */
export default async function DirectPromotionLayout({ children }: { children: ReactNode }) {
  const section = getNavSection('direct');
  const { band, activeMembership } = await getBandContext();
  return (
    <GuideProvider key={band.id} bandId={band.id} canWrite={roleAtLeast(activeMembership.role, 'member')} config={GUIDE}>
      <PageHeader title={section.label} description={section.description} actions={<GuideToggle />} />
      <GuideDock>
        <SectionTabs tabs={DIRECT_TABS} label={OUTREACH_COPY.tabsLabel} />
        {children}
      </GuideDock>
    </GuideProvider>
  );
}
