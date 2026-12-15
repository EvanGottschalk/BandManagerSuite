import { PROFILE_TABS } from '@config/band_profile';
import { FINANCE_TABS } from '@config/finance';
import { GIGS_TABS } from '@config/gigs';
import { MUSIC_TABS } from '@config/music';
import { DIRECT_TABS } from '@config/outreach';
import { SETTINGS_TABS } from '@config/settings';
import { SOCIAL_TABS } from '@config/social';
import { BUILT_THROUGH_PHASE, NAV_SECTIONS, PAGE_LABEL_SEPARATOR, type NavSectionId } from '@config/navigation';

export type AppPage = { id: string; label: string; href: string };

const builtSections = () => NAV_SECTIONS.filter((s) => s.plannedPhase <= BUILT_THROUGH_PHASE);

// Sections with sub-page tabs. Each tab except the first (the section's own page) becomes
// a linkable page with the id `<section>_<tab>`.
const SECTION_TABS: { section: NavSectionId; tabs: readonly { id: string; label: string; href: string }[] }[] = [
  { section: 'profile', tabs: PROFILE_TABS },
  { section: 'music', tabs: MUSIC_TABS },
  { section: 'gigs', tabs: GIGS_TABS },
  { section: 'finance', tabs: FINANCE_TABS },
  { section: 'direct', tabs: DIRECT_TABS },
  { section: 'social', tabs: SOCIAL_TABS },
  { section: 'settings', tabs: SETTINGS_TABS },
];

/** Pages the AI may link to with link_to_page: built sections plus their sub-page tabs. */
export function linkablePages(): AppPage[] {
  const built = builtSections();
  const sections = built.map((s) => ({ id: s.id, label: s.label, href: s.href }));
  const tabs = SECTION_TABS.flatMap(({ section, tabs: list }) => {
    const parent = built.find((s) => s.id === section);
    if (!parent) return [];
    return list
      .filter((t) => t.href !== parent.href)
      .map((t) => ({ id: `${section}_${t.id}`, label: `${parent.label}${PAGE_LABEL_SEPARATOR}${t.label}`, href: t.href }));
  });
  return [...sections, ...tabs];
}

/** Sections not built yet, for the AI's "coming soon" list. */
export function comingSoonSections(): { label: string; description: string }[] {
  return NAV_SECTIONS.filter((s) => s.plannedPhase > BUILT_THROUGH_PHASE).map((s) => ({
    label: s.label,
    description: s.description,
  }));
}
