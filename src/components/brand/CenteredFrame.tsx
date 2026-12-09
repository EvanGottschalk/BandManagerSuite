import type { ReactNode } from 'react';
import { MadeByCredit } from './MadeByCredit';
import { Wordmark } from './Wordmark';

/** Full-screen centered layout for pages outside the app shell (sign-in, onboarding, errors). */
export function CenteredFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-12">
      {/* Soft purple glow behind the card (transparent in light mode via the glow token). */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/3 left-1/2 size-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-purple-glow blur-[140px]"
      />
      <div className="relative flex w-full max-w-md flex-col items-center gap-8">
        <Wordmark size="lg" />
        <div className="w-full">{children}</div>
        <MadeByCredit />
      </div>
    </div>
  );
}
