import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ICON_SIZE } from '@config/ui_config';
import { cn } from '@/lib/cn';

/** Centered "nothing here yet" block: icon, title, body text, and optional actions. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  actions,
  className,
}: {
  icon: LucideIcon;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center px-4 py-10 text-center', className)}>
      <span className="mb-4 inline-flex size-14 items-center justify-center rounded-full border-brand border-line text-purple">
        <Icon size={ICON_SIZE.emptyState} strokeWidth={1.75} />
      </span>
      <h2 className="text-lg font-semibold italic tracking-tight">{title}</h2>
      {children && <div className="mt-2 max-w-md text-sm text-fg-muted">{children}</div>}
      {actions && <div className="mt-6 flex flex-wrap justify-center gap-3">{actions}</div>}
    </div>
  );
}
