import Link from 'next/link';
import type { ReactNode } from 'react';
import { APP_STATE_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { MAIN_CONTENT_ID } from '@config/ui_config';
import { Wordmark } from '@/components/brand/Wordmark';
import { BandSwitcher } from './BandSwitcher';
import { MobileTabBar } from './MobileTabBar';
import { Sidebar } from './Sidebar';
import type { ShellProps } from './types';
import { UserMenu } from './UserMenu';

/**
 * Signed-in app frame.
 * Desktop: left sidebar + top bar. Mobile: top bar + bottom tab bar (with a "More" sheet).
 */
export function AppShell({ children, ...props }: ShellProps & { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:flex">
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only z-50 rounded-full bg-purple px-4 py-2 text-sm font-semibold text-on-purple focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {APP_STATE_COPY.skipToContent}
      </a>
      <Sidebar initialCollapsed={props.sidebarCollapsed} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-(--bms-top-bar-height) shrink-0 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md lg:px-8">
          <Link href={DEFAULT_ROUTE} className="shrink-0 lg:hidden">
            <Wordmark compact />
          </Link>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <BandSwitcher bands={props.bands} activeBandId={props.activeBandId} />
            {/* Keyed by theme so a change made in Settings shows here too. */}
            <UserMenu key={props.themePreference} user={props.user} initialTheme={props.themePreference} />
          </div>
        </header>

        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 focus:outline-none px-4 pt-6 pb-[calc(var(--bms-mobile-tab-bar-height)+env(safe-area-inset-bottom)+1.5rem)] sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">
          <div className="mx-auto w-full max-w-(--bms-content-max-width)">{children}</div>
        </main>
      </div>

      <MobileTabBar />
    </div>
  );
}
