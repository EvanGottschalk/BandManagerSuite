import { PWA_APPLE_ICON_SIZE } from '@config/pwa';
import { iconResponse } from '@/lib/pwa/iconMark';

// Home-screen icon for iPhone and iPad (Next.js links it as apple-touch-icon).
export const size = { width: PWA_APPLE_ICON_SIZE, height: PWA_APPLE_ICON_SIZE };
export const contentType = 'image/png';

export default function AppleIcon() {
  // iOS rounds the corners itself, so use the full-bleed (maskable) layout.
  return iconResponse(PWA_APPLE_ICON_SIZE, true);
}
