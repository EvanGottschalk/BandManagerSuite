import { SectionPlaceholder } from '@/components/sections/SectionPlaceholder';
import { sectionMetadata } from '@/lib/metadata';

export const metadata = sectionMetadata('profile');

export default function BandProfilePage() {
  return <SectionPlaceholder sectionId="profile" />;
}
