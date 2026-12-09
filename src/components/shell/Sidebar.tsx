'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SHELL_COPY } from '@config/copy';
import { DEFAULT_ROUTE, NAV_SECTIONS, type NavSection } from '@config/navigation';
import { ICON_SIZE, SIDEBAR_COOKIE_MAX_AGE_SECONDS, SIDEBAR_COOKIE_NAME } from '@config/ui_config';
import { MadeByCredit } from '@/components/brand/MadeByCredit';
import { Wordmark } from '@/components/brand/Wordmark';
import { NavDots } from '@/components/ui/NavDots';
import { setClientCookie } from '@/lib/client/dom';
import { cn } from '@/lib/cn';
import { findSectionForPath } from '@/lib/navigation';

const MAIN_SECTIONS = NAV_SECTIONS.filter((s) => s.group === 'main');
const FOOTER_SECTIONS = NAV_SECTIONS.filter((s) => s.group === 'footer');

/** Desktop navigation (hidden below the `lg` breakpoint, where MobileTabBar takes over). */
export function Sidebar({ initialCollapsed }: { initialCollapsed: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const activeId = findSectionForPath(usePathname())?.id;

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    setClientCookie(SIDEBAR_COOKIE_NAME, String(next), SIDEBAR_COOKIE_MAX_AGE_SECONDS);
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? SHELL_COPY.expandSidebar : SHELL_COPY.collapseSidebar;

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 ease-out lg:flex',
        collapsed ? 'w-(--bms-sidebar-collapsed-width)' : 'w-(--bms-sidebar-width)',
      )}
    >
      <div
        className={cn(
          'flex h-(--bms-top-bar-height) shrink-0 items-center',
          collapsed ? 'justify-center' : 'px-5',
        )}
      >
        <Link href={DEFAULT_ROUTE} className="rounded-full focus-visible:outline-2 focus-visible:outline-purple">
          <Wordmark compact={collapsed} />
        </Link>
      </div>

      <nav aria-label={SHELL_COPY.mainNavLabel} className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="flex flex-col gap-1">
          {MAIN_SECTIONS.map((section) => (
            <li key={section.id}>
              <SidebarLink section={section} active={section.id === activeId} collapsed={collapsed} />
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex flex-col gap-1 border-t border-line px-3 py-3">
        {FOOTER_SECTIONS.map((section) => (
          <SidebarLink
            key={section.id}
            section={section}
            active={section.id === activeId}
            collapsed={collapsed}
          />
        ))}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          className={cn(
            'flex h-10 cursor-pointer items-center gap-3 rounded-full px-3.5 text-sm text-fg-subtle transition-colors hover:bg-surface-hover hover:text-fg',
            collapsed && 'justify-center px-0',
          )}
        >
          <ToggleIcon size={ICON_SIZE.nav} strokeWidth={1.75} />
          {!collapsed && <span>{toggleLabel}</span>}
        </button>
        {!collapsed && <MadeByCredit className="px-3.5 pt-2" />}
      </div>
    </aside>
  );
}

function SidebarLink({
  section,
  active,
  collapsed,
}: {
  section: NavSection;
  active: boolean;
  collapsed: boolean;
}) {
  const Icon = section.icon;
  return (
    <Link
      href={section.href}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? section.label : undefined}
      className={cn(
        'relative flex h-11 items-center gap-3 rounded-full border-brand px-3.5 text-sm font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-purple',
        collapsed && 'justify-center px-0',
        active
          ? 'border-purple/45 bg-purple-soft text-fg'
          : 'border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg',
      )}
    >
      <Icon size={ICON_SIZE.nav} strokeWidth={1.75} className={cn('shrink-0', active && 'text-purple')} />
      {!collapsed && <span className="truncate">{section.label}</span>}
      {active && (
        <NavDots
          className={cn(
            'text-purple',
            collapsed ? 'absolute bottom-1 left-1/2 -translate-x-1/2' : 'ml-auto',
          )}
        />
      )}
    </Link>
  );
}
