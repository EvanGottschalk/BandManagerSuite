import { NAV_SECTIONS, type NavSection, type NavSectionId } from '@config/navigation';

export function getNavSection(id: NavSectionId): NavSection {
  const section = NAV_SECTIONS.find((s) => s.id === id);
  if (!section) throw new Error(`Unknown nav section: ${id}`);
  return section;
}

/** The section a path belongs to: exact match or a sub-route ("/music/abc" → Music). */
export function findSectionForPath(pathname: string): NavSection | undefined {
  return NAV_SECTIONS.find(
    (s) => pathname === s.href || pathname.startsWith(`${s.href}/`),
  );
}
