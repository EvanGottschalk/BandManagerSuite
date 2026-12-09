import { SectionPlaceholder } from '@/components/sections/SectionPlaceholder';
import { sectionMetadata } from '@/lib/metadata';

export const metadata = sectionMetadata('music');

export default function MusicManagerPage() {
  return <SectionPlaceholder sectionId="music" />;
}
