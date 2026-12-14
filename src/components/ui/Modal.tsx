'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { FORM_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';

/**
 * Centered dialog on desktop, bottom sheet on phones. Controlled: pass `open` and `onOpenChange`.
 * Built on Radix Dialog (focus trap, Escape to close, scroll lock).
 */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean; // For long content (an email conversation, a review queue)
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay backdrop-blur-sm" />
        <Dialog.Content
          // Radix wires up the Description automatically; without one, opt out explicitly.
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={
            'fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto rounded-t-card border-t border-line bg-surface ' +
            'px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] ' +
            'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 ' +
            'sm:rounded-card sm:border sm:p-6 ' +
            (wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')
          }
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-xl font-semibold italic tracking-tight">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-sm text-fg-muted">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label={FORM_COPY.close}
              className="-mt-1 -mr-1 inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-surface-hover"
            >
              <X size={ICON_SIZE.nav} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
