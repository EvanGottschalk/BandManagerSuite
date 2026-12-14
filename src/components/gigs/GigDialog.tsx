'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { GIG_COPY } from '@config/copy';
import { GIG_ROUTE_PREFIX } from '@config/gigs';
import { Modal } from '@/components/ui/Modal';
import type { BookingContactOption, GigView, VenueOption } from '@/server/gigs/queries';
import { GigForm } from './GigForm';

export type GigDialogTarget = { gig: GigView } | { gig: null; date?: string; venueId?: string } | null;

/** The add/edit gig dialog. A new gig opens its page after saving. */
export function GigDialog({
  bandId,
  target,
  venues,
  contacts,
  onClose,
}: {
  bandId: string;
  target: GigDialogTarget;
  venues: VenueOption[];
  contacts: BookingContactOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const creating = target !== null && target.gig === null;
  const onSaved = useCallback(
    (gigId: string) => {
      onClose();
      if (creating) router.push(`${GIG_ROUTE_PREFIX}/${gigId}`);
    },
    [creating, onClose, router],
  );
  if (!target) return null;

  return (
    <Modal open onOpenChange={(open) => !open && onClose()} title={target.gig ? GIG_COPY.dialogEditTitle : GIG_COPY.dialogAddTitle}>
      <GigForm
        bandId={bandId}
        gig={target.gig}
        venues={venues}
        contacts={contacts}
        defaults={target.gig ? undefined : { date: target.date, venueId: target.venueId }}
        onSaved={onSaved}
        onCancel={onClose}
      />
    </Modal>
  );
}
