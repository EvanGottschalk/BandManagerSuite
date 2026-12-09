import { SectionPlaceholder } from '@/components/sections/SectionPlaceholder';
import { sectionMetadata } from '@/lib/metadata';

export const metadata = sectionMetadata('gigs');

export default function GigsPage() {
  return <SectionPlaceholder sectionId="gigs" />;
}
