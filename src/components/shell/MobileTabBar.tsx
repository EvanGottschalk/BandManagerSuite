'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SHELL_COPY } from '@config/copy';
import { MOBILE_MORE_TAB, NAV_SECTIONS } from '@config/navigation';
import { ICON_SIZE } from '@config/ui_config';
import { NavDots } from '@/components/ui/NavDots';
import { cn } from '@/lib/cn';
import { findSectionForPath } from '@/lib/navigation';

const TAB_SECTIONS = NAV_SECTIONS.filter((s) => s.mobile === 'tab');
const MORE_SECTIONS = NAV_SECTIONS.filter((s) => s.mobile === 'more');

const tabClasses =
  'relative flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-purple';

/** Bottom tab bar for phones/tablets (below `lg`). Secondary sections live in the "More" sheet. */
export function MobileTabBar() {
  const [moreOpen, setMoreOpen] = useState(false);
  const active = findSectionForPath(usePathname());
  const moreActive = active?.mobile === 'more';
  const MoreIcon = MOBILE_MORE_TAB.icon;

  return (
    <nav
      aria-label={SHELL_COPY.mobileNavLabel}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="grid h-(--bms-mobile-tab-bar-height) grid-cols-5">
        {TAB_SECTIONS.map((section) => {
          const isActive = section.id === active?.id;
          const Icon = section.icon;
          return (
            <li key={section.id}>
              <Link
                href={section.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(tabClasses, isActive ? 'text-fg' : 'text-fg-subtle')}
              >
                <TabIndicator active={isActive} />
                <Icon size={ICON_SIZE.nav} strokeWidth={1.75} className={cn(isActive && 'text-purple')} />
                {section.shortLabel}
              </Link>
            </li>
          );
        })}
        <li>
          <Dialog.Root open={moreOpen} onOpenChange={setMoreOpen}>
            <Dialog.Trigger className={cn(tabClasses, moreActive ? 'text-fg' : 'text-fg-subtle')}>
              <TabIndicator active={moreActive} />
              <MoreIcon size={ICON_SIZE.nav} strokeWidth={1.75} className={cn(moreActive && 'text-purple')} />
              {MOBILE_MORE_TAB.label}
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay backdrop-blur-sm lg:hidden" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-x-0 bottom-0 z-50 rounded-t-card border-t border-line bg-surface px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] lg:hidden"
              >
                <div className="mb-3 flex items-center justify-between px-2">
                  <Dialog.Title className="text-base font-semibold italic">
                    {SHELL_COPY.moreSheetTitle}
                  </Dialog.Title>
                  <Dialog.Close
                    aria-label={SHELL_COPY.closeSheet}
                    className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-surface-hover"
                  >
                    <X size={ICON_SIZE.nav} />
                  </Dialog.Close>
                </div>
                <ul className="flex flex-col gap-1">
                  {MORE_SECTIONS.map((section) => {
                    const isActive = section.id === active?.id;
                    const Icon = section.icon;
                    return (
                      <li key={section.id}>
                        <Link
                          href={section.href}
                          onClick={() => setMoreOpen(false)}
                          aria-current={isActive ? 'page' : undefined}
                          className={cn(
                            'flex items-center gap-3 rounded-full border-brand px-4 py-3 text-sm font-medium',
                            isActive
                              ? 'border-purple/45 bg-purple-soft text-fg'
                              : 'border-transparent text-fg-muted hover:bg-surface-hover',
                          )}
                        >
                          <Icon size={ICON_SIZE.nav} strokeWidth={1.75} className={cn(isActive && 'text-purple')} />
                          {section.label}
                          {isActive && <NavDots className="ml-auto text-purple" />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </li>
      </ul>
    </nav>
  );
}

/** Three dots above the active tab's icon, like the dots over the "i" in the Night Delay logo. */
function TabIndicator({ active }: { active: boolean }) {
  return (
    <NavDots
      className={cn(
        'absolute top-1.5 left-1/2 -translate-x-1/2 text-purple transition-opacity',
        active ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}
