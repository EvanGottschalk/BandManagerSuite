import type { MetadataRoute } from 'next';
import { PWA_ICON_ROUTE, PWA_ICON_SIZES, PWA_MANIFEST, PWA_MASKABLE_SUFFIX } from '@config/pwa';

/** Web app manifest (served at /manifest.webmanifest and linked from every page). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PWA_MANIFEST.name,
    short_name: PWA_MANIFEST.shortName,
    description: PWA_MANIFEST.description,
    start_url: PWA_MANIFEST.startUrl,
    scope: PWA_MANIFEST.scope,
    display: PWA_MANIFEST.display,
    orientation: PWA_MANIFEST.orientation,
    background_color: PWA_MANIFEST.backgroundColor,
    theme_color: PWA_MANIFEST.themeColor,
    categories: [...PWA_MANIFEST.categories],
    icons: PWA_ICON_SIZES.flatMap((size) => [
      { src: `${PWA_ICON_ROUTE}/${size}`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' as const },
      { src: `${PWA_ICON_ROUTE}/${size}${PWA_MASKABLE_SUFFIX}`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'maskable' as const },
    ]),
  };
}
