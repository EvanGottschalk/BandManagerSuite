import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { FONT_BRAND } from '@config/fonts';
import {
  SITE_DESCRIPTION,
  SITE_HTML_LANG,
  SITE_LOCALE,
  SITE_NAME,
  SITE_TITLE,
  SITE_TITLE_TEMPLATE,
  SITE_URL,
} from '@config/site_metadata';
import { PWA_MANIFEST } from '@config/pwa';
import { THEME_BROWSER_COLOR, THEME_MEDIA_QUERIES } from '@config/theme';
import { ServiceWorkerRegistrar } from '@/components/pwa/ServiceWorkerRegistrar';
import { buildThemeCss } from '@/lib/theme/css';
import { getThemePreference } from '@/server/theme/preference';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: SITE_TITLE_TEMPLATE },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: SITE_LOCALE,
    type: 'website',
  },
  // Installed on iPhone/iPad: open full screen, with the status bar over the dark canvas.
  appleWebApp: { capable: true, title: PWA_MANIFEST.shortName, statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: THEME_MEDIA_QUERIES.dark, color: THEME_BROWSER_COLOR.dark },
    { media: THEME_MEDIA_QUERIES.light, color: THEME_BROWSER_COLOR.light },
  ],
  viewportFit: 'cover', // Lets the mobile tab bar sit under the iPhone home indicator (uses safe-area insets)
};

const THEME_CSS = buildThemeCss();

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await getThemePreference();
  return (
    <html lang={SITE_HTML_LANG} data-theme={theme} className={FONT_BRAND.variable} suppressHydrationWarning>
      <head>
        <style id="bms-theme" dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
      </head>
      <body className="bg-canvas font-sans text-fg antialiased">
        {children}
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
