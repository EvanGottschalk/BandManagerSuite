'use client';

import { useActionState, useEffect } from 'react';
import { BOOKING_CONTACT_TYPES, CONTACT_LIMITS, CONTACT_TYPES } from '@config/contacts';
import { CONTACT_COPY, FORM_COPY } from '@config/copy';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { saveContactAction } from '@/server/gigs/actions';
import type { ContactView } from '@/server/gigs/queries';
import type { ContactFormState } from '@/server/gigs/schema';

const typeOptions = CONTACT_TYPES.filter((t) => BOOKING_CONTACT_TYPES.includes(t.id)).map((t) => ({ value: t.id, label: t.label }));

/** Add or edit a booking contact (a new one is linked to `venueId`). */
export function ContactForm({
  bandId,
  venueId,
  contact,
  onDone,
}: {
  bandId: string;
  venueId: string | null;
  contact: ContactView | null;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveContactAction, {} as ContactFormState);
  const initial = state.values ?? {
    type: contact?.type ?? BOOKING_CONTACT_TYPES[0]!,
    name: contact?.name ?? '',
    organization: contact?.organization ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    website: contact?.website ?? '',
    notes: contact?.notes ?? '',
  };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  // A contact of another type (added later in Direct Promotion) keeps its type in the list.
  const options =
    contact && !typeOptions.some((o) => o.value === contact.type)
      ? [...typeOptions, { value: contact.type, label: CONTACT_TYPES.find((t) => t.id === contact.type)?.label ?? contact.type }]
      : typeOptions;

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {contact && <input type="hidden" name="contactId" value={contact.id} />}
      {!contact && venueId && <input type="hidden" name="venueId" value={venueId} />}
      <div className="grid gap-5 sm:grid-cols-[1fr_10rem]">
        <TextField
          name="name"
          required
          autoFocus
          maxLength={CONTACT_LIMITS.nameMaxLength}
          label={CONTACT_COPY.nameLabel}
          defaultValue={initial.name}
          error={errors.name}
        />
        <SelectField name="type" label={CONTACT_COPY.typeLabel} options={options} defaultValue={initial.type} error={errors.type} />
      </div>
      <TextField
        name="organization"
        maxLength={CONTACT_LIMITS.organizationMaxLength}
        label={CONTACT_COPY.organizationLabel}
        labelAside={FORM_COPY.optional}
        defaultValue={initial.organization}
        error={errors.organization}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="email"
          type="email"
          maxLength={CONTACT_LIMITS.emailMaxLength}
          label={CONTACT_COPY.emailLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.email}
          error={errors.email}
        />
        <TextField
          name="phone"
          type="tel"
          maxLength={CONTACT_LIMITS.phoneMaxLength}
          label={CONTACT_COPY.phoneLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.phone}
          error={errors.phone}
        />
      </div>
      <TextField
        name="website"
        type="url"
        maxLength={CONTACT_LIMITS.websiteMaxLength}
        label={CONTACT_COPY.websiteLabel}
        labelAside={FORM_COPY.optional}
        defaultValue={initial.website}
        error={errors.website}
      />
      <TextArea
        name="notes"
        rows={PROFILE_TEXTAREA_ROWS.memberBio}
        maxLength={CONTACT_LIMITS.notesMaxLength}
        label={CONTACT_COPY.notesLabel}
        labelAside={FORM_COPY.optional}
        placeholder={CONTACT_COPY.notesPlaceholder}
        defaultValue={initial.notes}
        error={errors.notes}
      />
      {state.formError && <Notice tone="danger">{state.formError}</Notice>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          {FORM_COPY.cancel}
        </Button>
        <Button type="submit" disabled={pending} className="sm:min-w-28">
          {pending ? <ThreeDotLoader className="text-on-purple" label={FORM_COPY.saving} /> : FORM_COPY.save}
        </Button>
      </div>
    </form>
  );
}
