import { A11Y_COPY } from '@config/copy';
import { THREE_DOT_LOADER } from '@config/ui_config';
import { cn } from '@/lib/cn';

const DOTS = [0, 1, 2] as const;

/**
 * Loading / "AI is thinking" indicator: the three dots from the Night Delay logo, pulsing in sequence.
 * Respects prefers-reduced-motion (see .bms-dot in globals.css).
 */
export function ThreeDotLoader({
  className,
  label = A11Y_COPY.loading,
}: {
  className?: string;
  label?: string;
}) {
  const { dotSizePx, gapPx, cycleMs, staggerMs } = THREE_DOT_LOADER;
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-flex items-center text-purple', className)}
      style={{ gap: gapPx }}
    >
      {DOTS.map((i) => (
        <span
          key={i}
          className="bms-dot rounded-full bg-current"
          style={{
            width: dotSizePx,
            height: dotSizePx,
            animation: `bms-dot-pulse ${cycleMs}ms ease-in-out ${i * staggerMs}ms infinite`,
          }}
        />
      ))}
    </span>
  );
}
