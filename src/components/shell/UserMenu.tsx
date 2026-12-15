'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, Download, LogOut, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useState, useTransition } from 'react';
import { PWA_COPY, SHELL_COPY, THEME_COPY } from '@config/copy';
import { THEME_PREFERENCES, type ThemePreference } from '@config/theme';
import { ICON_SIZE } from '@config/ui_config';
import { applyThemeToDocument } from '@/lib/client/dom';
import { promptInstall, useInstallState } from '@/lib/client/pwa';
import { cn } from '@/lib/cn';
import { isThemePreference } from '@/lib/theme/css';
import { signOutAction } from '@/server/auth/actions';
import { setThemePreferenceAction } from '@/server/theme/actions';
import { menuContentClasses, menuItemClasses, menuLabelClasses, menuSeparatorClasses } from './menuStyles';
import type { ShellUser } from './types';

const THEME_ICONS: Record<ThemePreference, LucideIcon> = {
  dark: Moon,
  light: Sun,
  system: Monitor,
};

/** Avatar button → account info, theme picker, sign out. */
export function UserMenu({
  user,
  initialTheme,
}: {
  user: ShellUser;
  initialTheme: ThemePreference;
}) {
  const [theme, setTheme] = useState(initialTheme);
  const [, startTransition] = useTransition();
  const installState = useInstallState();
  const displayName = user.name || user.email || '';

  function selectTheme(value: string) {
    if (!isThemePreference(value)) return;
    setTheme(value);
    applyThemeToDocument(value);
    startTransition(() => setThemePreferenceAction(value));
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={SHELL_COPY.accountMenuLabel}
        className={cn(
          'inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-brand border-line bg-surface-raised text-sm font-bold transition-colors',
          'hover:border-line-strong data-[state=open]:border-line-strong focus-visible:outline-2 focus-visible:outline-purple',
        )}
      >
        {displayName.charAt(0).toUpperCase()}
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className={cn(menuContentClasses, 'w-64')}>
          <div className="px-2.5 py-2">
            {user.name && <p className="truncate text-sm font-semibold">{user.name}</p>}
            {user.email && <p className="truncate text-xs text-fg-muted">{user.email}</p>}
          </div>
          <DropdownMenu.Separator className={menuSeparatorClasses} />
          <DropdownMenu.Label className={menuLabelClasses}>{SHELL_COPY.themeHeading}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={selectTheme}>
            {THEME_PREFERENCES.map((option) => {
              const Icon = THEME_ICONS[option];
              return (
                <DropdownMenu.RadioItem key={option} value={option} className={menuItemClasses}>
                  <Icon size={ICON_SIZE.menu} className="text-fg-muted" />
                  {THEME_COPY[option]}
                  <DropdownMenu.ItemIndicator className="ml-auto text-purple">
                    <Check size={ICON_SIZE.menu} />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              );
            })}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className={menuSeparatorClasses} />
          {installState === 'prompt' && (
            <DropdownMenu.Item className={menuItemClasses} onSelect={() => void promptInstall()}>
              <Download size={ICON_SIZE.menu} className="text-fg-muted" />
              {PWA_COPY.installMenu}
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item
            className={menuItemClasses}
            onSelect={() => startTransition(() => signOutAction())}
          >
            <LogOut size={ICON_SIZE.menu} className="text-fg-muted" />
            {SHELL_COPY.signOut}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
