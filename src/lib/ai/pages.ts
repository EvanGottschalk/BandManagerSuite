import { PROFILE_TABS } from '@config/band_profile';
import { BUILT_THROUGH_PHASE, NAV_SECTIONS, PAGE_LABEL_SEPARATOR } from '@config/navigation';

export type AppPage = { id: string; label: string; href: string };

const builtSections = () => NAV_SECTIONS.filter((s) => s.plannedPhase <= BUILT_THROUGH_PHASE);

/** Pages the AI may link to with link_to_page: built sections plus the Band Profile sub-pages. */
export function linkablePages(): AppPage[] {
  const profile = NAV_SECTIONS.find((s) => s.id === 'profile');
  const sections = builtSections().map((s) => ({ id: s.id, label: s.label, href: s.href }));
  const tabs = PROFILE_TABS.filter((t) => t.href !== profile?.href).map((t) => ({
    id: `profile_${t.id}`,
    label: `${profile?.label ?? ''}${PAGE_LABEL_SEPARATOR}${t.label}`,
    href: t.href,
  }));
  return [...sections, ...tabs];
}

/** Sections not built yet, for the AI's "coming soon" list. */
export function comingSoonSections(): { label: string; description: string }[] {
  return NAV_SECTIONS.filter((s) => s.plannedPhase > BUILT_THROUGH_PHASE).map((s) => ({
    label: s.label,
    description: s.description,
  }));
}
