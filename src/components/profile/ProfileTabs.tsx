'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PROFILE_TABS } from '@config/band_profile';
import { PROFILE_COPY } from '@config/copy';
import { cn } from '@/lib/cn';

/** Pill tabs for the Band Profile sub-pages. Scrolls sideways on narrow screens. */
export function ProfileTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label={PROFILE_COPY.tabsLabel} className="-mx-1 mb-8 overflow-x-auto px-1">
      <ul className="flex w-max gap-2">
        {PROFILE_TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-9 items-center rounded-full border-brand px-4 text-sm font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple',
                  active
                    ? 'border-purple/45 bg-purple-soft text-fg'
                    : 'border-line text-fg-muted hover:bg-surface-hover hover:text-fg',
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
