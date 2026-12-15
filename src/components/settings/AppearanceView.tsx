'use client';

import { Check, Download, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { APPEARANCE_COPY, THEME_COPY } from '@config/copy';
import { THEME_PREFERENCES, type ThemePreference } from '@config/theme';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { applyThemeToDocument } from '@/lib/client/dom';
import { promptInstall, useInstallState } from '@/lib/client/pwa';
import { cn } from '@/lib/cn';
import { setThemePreferenceAction } from '@/server/theme/actions';
import { SettingsCard } from './SettingsCard';

const THEME_ICONS: Record<ThemePreference, LucideIcon> = { dark: Moon, light: Sun, system: Monitor };

/** Settings → Appearance & app: theme, and installing the app on this device. */
export function AppearanceView({ initialTheme }: { initialTheme: ThemePreference }) {
  const router = useRouter();
  const [theme, setTheme] = useState(initialTheme);
  const [, startTransition] = useTransition();

  function pick(value: ThemePreference) {
    setTheme(value);
    applyThemeToDocument(value);
    startTransition(async () => {
      await setThemePreferenceAction(value);
      router.refresh(); // The account menu shows the theme too
    });
  }

  return (
    <>
      <SettingsCard title={APPEARANCE_COPY.themeTitle} description={APPEARANCE_COPY.themeBody}>
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="sr-only">{APPEARANCE_COPY.themeTitle}</legend>
          {THEME_PREFERENCES.map((option) => {
            const Icon = THEME_ICONS[option];
            const selected = option === theme;
            return (
              <label
                key={option}
                className={cn(
                  'flex cursor-pointer flex-col items-start gap-2 rounded-control border-brand p-4 transition-colors',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-purple',
                  selected ? 'border-purple bg-purple-soft' : 'border-line hover:bg-surface-hover',
                )}
              >
                <input type="radio" name="theme" value={option} checked={selected} onChange={() => pick(option)} className="sr-only" />
                <span className="flex w-full items-center justify-between">
                  <Icon size={ICON_SIZE.nav} className={selected ? 'text-purple' : 'text-fg-muted'} aria-hidden />
                  {selected && <Check size={ICON_SIZE.menu} className="text-purple" aria-hidden />}
                </span>
                <span className="font-semibold">{THEME_COPY[option]}</span>
                <span className="text-sm text-fg-muted">{APPEARANCE_COPY.themeHints[option]}</span>
              </label>
            );
          })}
        </fieldset>
      </SettingsCard>

      <SettingsCard title={APPEARANCE_COPY.installTitle} description={APPEARANCE_COPY.installBody}>
        <InstallControls />
      </SettingsCard>
    </>
  );
}

function InstallControls() {
  const state = useInstallState();
  if (state === 'installed') return <Notice tone="success">{APPEARANCE_COPY.installed}</Notice>;
  if (state === 'prompt') {
    return (
      <Button className="self-start" onClick={() => void promptInstall()}>
        <Download size={ICON_SIZE.button} aria-hidden />
        {APPEARANCE_COPY.installButton}
      </Button>
    );
  }
  if (state === 'ios') return <Notice tone="info">{APPEARANCE_COPY.installIos}</Notice>;
  if (state === 'manual') return <Notice tone="info">{APPEARANCE_COPY.installOther}</Notice>;
  return <Notice tone="info">{APPEARANCE_COPY.installDev}</Notice>;
}
