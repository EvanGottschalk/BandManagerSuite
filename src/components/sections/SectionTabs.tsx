'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

export type SectionTab = { id: string; label: string; href: string; activeUnder?: string };

/** True when `tab` is the current page (or `pathname` is one of its child pages). */
export function isTabActive(tab: SectionTab, pathname: string): boolean {
  return pathname === tab.href || (tab.activeUnder !== undefined && pathname.startsWith(`${tab.activeUnder}/`));
}

/** Pill tabs for a section's sub-pages. Scrolls sideways on narrow screens. */
export function SectionTabs({ tabs, label }: { tabs: readonly SectionTab[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="-mx-1 mb-8 overflow-x-auto px-1">
      <ul className="flex w-max gap-2">
        {tabs.map((tab) => {
          const active = isTabActive(tab, pathname);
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
