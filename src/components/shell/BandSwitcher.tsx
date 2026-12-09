'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTransition } from 'react';
import { ONBOARDING_NEW_BAND_PARAM, AUTH_ROUTES } from '@config/auth';
import { SHELL_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { setActiveBandAction } from '@/server/bands/actions';
import { menuContentClasses, menuItemClasses, menuLabelClasses, menuSeparatorClasses } from './menuStyles';
import type { ShellBand } from './types';

const CREATE_BAND_HREF = `${AUTH_ROUTES.onboarding}?${ONBOARDING_NEW_BAND_PARAM}=1`;

/** Top-bar dropdown showing the active band; switches between the user's bands. */
export function BandSwitcher({ bands, activeBandId }: { bands: ShellBand[]; activeBandId: string }) {
  const [pending, startTransition] = useTransition();
  const active = bands.find((b) => b.id === activeBandId);

  function selectBand(bandId: string) {
    if (bandId === activeBandId) return;
    startTransition(() => setActiveBandAction(bandId));
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={SHELL_COPY.bandSwitcherLabel}
        className={cn(
          'flex h-10 max-w-[60vw] cursor-pointer items-center gap-2.5 rounded-full border-brand border-line py-1 pr-3 pl-1 text-sm font-semibold transition-colors sm:max-w-xs',
          'hover:border-line-strong data-[state=open]:border-line-strong focus-visible:outline-2 focus-visible:outline-purple',
        )}
      >
        <BandAvatar name={active?.name ?? ''} />
        <span className="truncate italic">{active?.name}</span>
        {pending ? (
          <ThreeDotLoader className="ml-auto" />
        ) : (
          <ChevronsUpDown size={ICON_SIZE.menu} className="ml-auto shrink-0 text-fg-subtle" />
        )}
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className={cn(menuContentClasses, 'w-72')}>
          <DropdownMenu.Label className={menuLabelClasses}>{SHELL_COPY.bandSwitcherHeading}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={activeBandId} onValueChange={selectBand}>
            {bands.map((band) => (
              <DropdownMenu.RadioItem key={band.id} value={band.id} className={menuItemClasses}>
                <BandAvatar name={band.name} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{band.name}</span>
                  <span className="text-xs text-fg-subtle">{SHELL_COPY.roleLabels[band.role]}</span>
                </span>
                <DropdownMenu.ItemIndicator className="ml-auto text-purple">
                  <Check size={ICON_SIZE.menu} />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className={menuSeparatorClasses} />
          <DropdownMenu.Item asChild className={menuItemClasses}>
            <Link href={CREATE_BAND_HREF}>
              <span className="inline-flex size-7 items-center justify-center rounded-full border border-dashed border-line text-fg-muted">
                <Plus size={ICON_SIZE.menu} />
              </span>
              {SHELL_COPY.createBand}
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function BandAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-purple-soft text-xs font-bold text-purple italic"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
