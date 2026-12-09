import { SectionPlaceholder } from '@/components/sections/SectionPlaceholder';
import { sectionMetadata } from '@/lib/metadata';

export const metadata = sectionMetadata('settings');

export default function SettingsPage() {
  return <SectionPlaceholder sectionId="settings" />;
}
