import Link from 'next/link';
import type { ReactNode } from 'react';
import { SOCIAL_GUIDE_STARTER_PROMPTS } from '@config/ai_prompts';
import { GUIDE_COPY, SOCIAL_COPY, SOCIAL_GUIDE_COPY } from '@config/copy';
import { SOCIAL_CONNECTIONS_ROUTE, SOCIAL_POSTS_PARAMS, SOCIAL_ROUTE_PREFIX, SOCIAL_TABS } from '@config/social';
import { GuideDock, GuideProvider, GuideToggle, type GuideConfig } from '@/components/chat/GuidePanel';
import { PageHeader } from '@/components/sections/PageHeader';
import { SectionTabs } from '@/components/sections/SectionTabs';
import { Notice } from '@/components/ui/Notice';
import { sectionMetadata } from '@/lib/metadata';
import { getNavSection } from '@/lib/navigation';
import { platformInfo } from '@/lib/social/posts';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listSocialConnections } from '@/server/social/connections';
import { countFailedPosts } from '@/server/social/queries';

export const metadata = sectionMetadata('social');

const GUIDE: GuideConfig = {
  section: 'social_promo',
  copy: {
    open: GUIDE_COPY.open,
    close: GUIDE_COPY.close,
    title: SOCIAL_GUIDE_COPY.title,
    newChat: GUIDE_COPY.newChat,
    history: GUIDE_COPY.history,
    loading: GUIDE_COPY.loading,
    placeholder: SOCIAL_GUIDE_COPY.placeholder,
  },
  empty: {
    title: SOCIAL_GUIDE_COPY.emptyTitle,
    body: SOCIAL_GUIDE_COPY.emptyBody,
    starterHeading: GUIDE_COPY.starterHeading,
    starters: [...SOCIAL_GUIDE_STARTER_PROMPTS],
  },
};

/** Social Media Promotion: header, alerts, tabs, and the Social Media guide panel. */
export default async function SocialPromotionLayout({ children }: { children: ReactNode }) {
  const section = getNavSection('social');
  const { band, activeMembership } = await getBandContext();
  const [failed, connections] = await Promise.all([countFailedPosts(band.id), listSocialConnections(band.id)]);
  const reconnect = connections.filter((c) => c.connection?.needsReconnect).map((c) => platformInfo(c.platform).label);
  return (
    <GuideProvider key={band.id} bandId={band.id} canWrite={roleAtLeast(activeMembership.role, 'member')} config={GUIDE}>
      <PageHeader title={section.label} description={section.description} actions={<GuideToggle />} />
      <GuideDock>
        {(failed > 0 || reconnect.length > 0) && (
          <div className="mb-6 flex flex-col gap-2" role="status">
            {failed > 0 && (
              <Notice tone="danger">
                {SOCIAL_COPY.failedAlert(failed)}{' '}
                <Link href={`${SOCIAL_ROUTE_PREFIX}?${SOCIAL_POSTS_PARAMS.view}=failed`} className="font-medium underline underline-offset-4">
                  {SOCIAL_COPY.failedAlertLink}
                </Link>
              </Notice>
            )}
            {reconnect.length > 0 && (
              <Notice tone="danger">
                {SOCIAL_COPY.reconnectAlert(reconnect.join(', '))}{' '}
                <Link href={SOCIAL_CONNECTIONS_ROUTE} className="font-medium underline underline-offset-4">
                  {SOCIAL_COPY.reconnectLink}
                </Link>
              </Notice>
            )}
          </div>
        )}
        <SectionTabs tabs={SOCIAL_TABS} label={SOCIAL_COPY.tabsLabel} />
        {children}
      </GuideDock>
    </GuideProvider>
  );
}
