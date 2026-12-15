import { APP_STATE_COPY } from '@config/copy';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';

/** Shown inside the app frame while a section's page loads (the sidebar stays usable). */
export default function AppLoading() {
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center">
      <ThreeDotLoader className="text-purple" />
      <span className="sr-only">{APP_STATE_COPY.loading}</span>
    </div>
  );
}
