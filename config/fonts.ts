// Font loading. next/font requires literal options written directly in the call,
// which is why the font setup lives here in config rather than in a component.
//
// Figtree: geometric sans with true italics. Italic headings echo the slanted
// Night Delay wordmark. Self-hosted at build time (no requests to Google at runtime).
import { Figtree } from 'next/font/google';

export const FONT_BRAND = Figtree({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--bms-font-brand', // Consumed in src/app/globals.css as Tailwind's --font-sans
});
