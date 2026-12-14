'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect } from 'react';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import { CONTACT_LIMITS, CONTACT_TYPES } from '@config/contacts';
import { FORM_COPY, OUTREACH_CONTACT_FORM_COPY as COPY } from '@config/copy';
import { DIRECT_CONTACTS_ROUTE, LIST_SEPARATOR, OUTREACH_LIMITS } from '@config/outreach';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { saveOutreachContactAction } from '@/server/outreach/actions';
import type { OutreachContactView } from '@/server/outreach/queries';
import type { OutreachContactFormState } from '@/server/outreach/schema';

const typeOptions = CONTACT_TYPES.map((t) => ({ value: t.id, label: t.label }));
const joinList = (items: string[]) => items.join(`${LIST_SEPARATOR} `);

export type ContactDialogTarget = { contact: OutreachContactView } | { contact: null } | null;

/** Add or edit a contact (all CRM fields). A new one opens its page after saving. */
export function OutreachContactDialog({
  bandId,
  target,
  onClose,
}: {
  bandId: string;
  target: ContactDialogTarget;
  onClose: () => void;
}) {
  if (!target) return null;
  return (
    <Modal open wide onOpenChange={(open) => !open && onClose()} title={target.contact ? COPY.dialogEditTitle : COPY.dialogAddTitle}>
      <ContactForm bandId={bandId} contact={target.contact} onClose={onClose} />
    </Modal>
  );
}

function ContactForm({ bandId, contact, onClose }: { bandId: string; contact: OutreachContactView | null; onClose: () => void }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveOutreachContactAction, {} as OutreachContactFormState);
  const initial = state.values ?? {
    type: contact?.type ?? CONTACT_TYPES[0]!.id,
    name: contact?.name ?? '',
    organization: contact?.organization ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    website: contact?.website ?? '',
    location: contact?.location ?? '',
    genres: joinList(contact?.genres ?? []),
    tags: joinList(contact?.tags ?? []),
    notes: contact?.notes ?? '',
    optedOut: contact?.optedOut ? 'on' : '',
  };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (!state.savedAt) return;
    onClose();
    if (!contact && state.contactId) router.push(`${DIRECT_CONTACTS_ROUTE}/${state.contactId}`);
  }, [state.savedAt, state.contactId, contact, onClose, router]);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {contact && <input type="hidden" name="contactId" value={contact.id} />}
      <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
        <TextField
          name="name"
          required
          autoFocus
          maxLength={CONTACT_LIMITS.nameMaxLength}
          label={COPY.nameLabel}
          defaultValue={initial.name}
          error={errors.name}
        />
        <SelectField name="type" label={COPY.typeLabel} options={typeOptions} defaultValue={initial.type} error={errors.type} />
      </div>
      <TextField
        name="organization"
        maxLength={CONTACT_LIMITS.organizationMaxLength}
        label={COPY.organizationLabel}
        labelAside={FORM_COPY.optional}
        placeholder={COPY.organizationPlaceholder}
        defaultValue={initial.organization}
        error={errors.organization}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="email"
          type="email"
          maxLength={CONTACT_LIMITS.emailMaxLength}
          label={COPY.emailLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.email}
          error={errors.email}
        />
        <TextField
          name="phone"
          type="tel"
          maxLength={CONTACT_LIMITS.phoneMaxLength}
          label={COPY.phoneLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.phone}
          error={errors.phone}
        />
        <TextField
          name="website"
          type="url"
          maxLength={CONTACT_LIMITS.websiteMaxLength}
          label={COPY.websiteLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.website}
          error={errors.website}
        />
        <TextField
          name="location"
          maxLength={OUTREACH_LIMITS.locationMaxLength}
          label={COPY.locationLabel}
          labelAside={FORM_COPY.optional}
          placeholder={COPY.locationPlaceholder}
          defaultValue={initial.location}
          error={errors.location}
        />
        <TextField
          name="genres"
          label={COPY.genresLabel}
          labelAside={FORM_COPY.optional}
          placeholder={COPY.genresPlaceholder}
          hint={COPY.listHint}
          defaultValue={initial.genres}
          error={errors.genres}
        />
        <TextField
          name="tags"
          label={COPY.tagsLabel}
          labelAside={FORM_COPY.optional}
          placeholder={COPY.tagsPlaceholder}
          hint={COPY.listHint}
          defaultValue={initial.tags}
          error={errors.tags}
        />
      </div>
      <TextArea
        name="notes"
        rows={PROFILE_TEXTAREA_ROWS.memberBio}
        maxLength={CONTACT_LIMITS.notesMaxLength}
        label={COPY.notesLabel}
        labelAside={FORM_COPY.optional}
        placeholder={COPY.notesPlaceholder}
        defaultValue={initial.notes}
        error={errors.notes}
      />
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="optedOut"
          defaultChecked={initial.optedOut === 'on' || initial.optedOut === 'true'}
          className="mt-0.5 size-4 shrink-0 cursor-pointer accent-purple"
        />
        <span>
          <span className="block font-medium">{COPY.optedOutLabel}</span>
          <span className="block text-xs text-fg-subtle">{COPY.optedOutHint}</span>
        </span>
      </label>
      {state.formError && <Notice tone="danger">{state.formError}</Notice>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose}>
          {FORM_COPY.cancel}
        </Button>
        <Button type="submit" disabled={pending} className="sm:min-w-28">
          {pending ? <ThreeDotLoader className="text-on-purple" label={FORM_COPY.saving} /> : FORM_COPY.save}
        </Button>
      </div>
    </form>
  );
}
