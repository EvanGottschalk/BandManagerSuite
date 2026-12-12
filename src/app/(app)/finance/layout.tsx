import type { ReactNode } from 'react';
import { FINANCE_COPY } from '@config/copy';
import { FINANCE_TABS } from '@config/finance';
import { PageHeader } from '@/components/sections/PageHeader';
import { SectionTabs } from '@/components/sections/SectionTabs';
import { sectionMetadata } from '@/lib/metadata';
import { getNavSection } from '@/lib/navigation';

export const metadata = sectionMetadata('finance');

/** Costs & Revenue section: shared header and tabs (Overview, Ledger, Projections, Import). */
export default function FinanceLayout({ children }: { children: ReactNode }) {
  const section = getNavSection('finance');
  return (
    <>
      <PageHeader title={section.label} description={section.description} />
      <SectionTabs tabs={FINANCE_TABS} label={FINANCE_COPY.tabsLabel} />
      {children}
    </>
  );
}
