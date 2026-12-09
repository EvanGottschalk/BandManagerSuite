import type { Metadata } from 'next';
import type { NavSectionId } from '@config/navigation';
import { getNavSection } from '@/lib/navigation';

/** Page <title> and description for a section, from config/navigation.ts. */
export function sectionMetadata(id: NavSectionId): Metadata {
  const section = getNavSection(id);
  return { title: section.label, description: section.description };
}
