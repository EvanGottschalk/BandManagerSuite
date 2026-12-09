import type { NavSectionId } from '@config/navigation';
import { SECTION_PLACEHOLDER_COPY } from '@config/copy';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { getNavSection } from '@/lib/navigation';
import { PageHeader } from './PageHeader';

/** Stand-in for a section that a later roadmap phase builds. Content comes from config/navigation.ts. */
export function SectionPlaceholder({ sectionId }: { sectionId: NavSectionId }) {
  const section = getNavSection(sectionId);
  return (
    <>
      <PageHeader title={section.label} description={section.description} />
      <Card>
        <EmptyState
          icon={section.icon}
          title={`${SECTION_PLACEHOLDER_COPY.phasePrefix} ${section.plannedPhase}`}
          actions={<ThreeDotLoader />}
        >
          <p>{SECTION_PLACEHOLDER_COPY.body}</p>
          <p className="mt-2 text-xs text-fg-subtle">{SECTION_PLACEHOLDER_COPY.planHint}</p>
        </EmptyState>
      </Card>
    </>
  );
}
