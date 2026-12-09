// Shared classes for Radix dropdown menus (BandSwitcher, UserMenu).

export const menuContentClasses =
  'z-50 min-w-56 rounded-control border border-line bg-surface-raised p-1.5 shadow-2xl shadow-overlay';

export const menuItemClasses =
  'flex cursor-pointer select-none items-center gap-3 rounded-[calc(var(--bms-radius-control)-4px)] px-2.5 py-2 text-sm text-fg outline-none ' +
  'data-[highlighted]:bg-surface-hover data-[disabled]:pointer-events-none data-[disabled]:opacity-50';

export const menuLabelClasses = 'px-2.5 pt-1.5 pb-1 text-xs font-semibold tracking-wide text-fg-subtle uppercase';

export const menuSeparatorClasses = 'my-1.5 h-px bg-line';
