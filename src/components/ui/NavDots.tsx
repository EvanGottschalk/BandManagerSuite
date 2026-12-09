import { NAV_ACTIVE_DOTS } from '@config/ui_config';
import { cn } from '@/lib/cn';

const DOTS = [0, 1, 2] as const;

/** Static three-dot marker (the logo's dots) used to mark the active navigation item. */
export function NavDots({ className }: { className?: string }) {
  const { dotSizePx, gapPx } = NAV_ACTIVE_DOTS;
  return (
    <span aria-hidden className={cn('inline-flex items-center', className)} style={{ gap: gapPx }}>
      {DOTS.map((i) => (
        <span
          key={i}
          className="rounded-full bg-current"
          style={{ width: dotSizePx, height: dotSizePx }}
        />
      ))}
    </span>
  );
}
