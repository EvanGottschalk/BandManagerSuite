import { SectionPlaceholder } from '@/components/sections/SectionPlaceholder';
import { sectionMetadata } from '@/lib/metadata';

export const metadata = sectionMetadata('manager');

export default function BandManagerPage() {
  return <SectionPlaceholder sectionId="manager" />;
}
