import { SectionPlaceholder } from '@/components/sections/SectionPlaceholder';
import { sectionMetadata } from '@/lib/metadata';

export const metadata = sectionMetadata('finance');

export default function CostsAndRevenuePage() {
  return <SectionPlaceholder sectionId="finance" />;
}
