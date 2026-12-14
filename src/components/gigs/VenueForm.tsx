'use client';

import { useActionState, useEffect } from 'react';
import { FORM_COPY, VENUE_COPY } from '@config/copy';
import { VENUE_LIMITS } from '@config/gigs';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { saveVenueAction } from '@/server/gigs/actions';
import type { VenueDetail } from '@/server/gigs/queries';
import type { VenueFormState } from '@/server/gigs/schema';

const text = (value: number | string | null | undefined) => (value === null || value === undefined ? '' : String(value));

/** Add or edit a venue. */
export function VenueForm({
  bandId,
  venue,
  onSaved,
  onCancel,
}: {
  bandId: string;
  venue: VenueDetail | null;
  onSaved: (venueId: string) => void;
  onCancel: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveVenueAction, {} as VenueFormState);
  const initial = state.values ?? {
    name: text(venue?.name),
    city: text(venue?.city),
    region: text(venue?.region),
    country: text(venue?.country),
    capacity: text(venue?.capacity),
    address: text(venue?.address),
    website: text(venue?.website),
    notes: text(venue?.notes),
  };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.savedAt && state.venueId) onSaved(state.venueId);
  }, [state.savedAt, state.venueId, onSaved]);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {venue && <input type="hidden" name="venueId" value={venue.id} />}
      <TextField
        name="name"
        required
        autoFocus
        maxLength={VENUE_LIMITS.nameMaxLength}
        label={VENUE_COPY.nameLabel}
        defaultValue={initial.name}
        error={errors.name}
      />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField name="city" maxLength={VENUE_LIMITS.cityMaxLength} label={VENUE_COPY.cityLabel} defaultValue={initial.city} error={errors.city} />
        <TextField
          name="region"
          maxLength={VENUE_LIMITS.regionMaxLength}
          label={VENUE_COPY.regionLabel}
          defaultValue={initial.region}
          error={errors.region}
        />
        <TextField
          name="country"
          maxLength={VENUE_LIMITS.countryMaxLength}
          label={VENUE_COPY.countryLabel}
          defaultValue={initial.country}
          error={errors.country}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-[8rem_1fr]">
        <TextField name="capacity" inputMode="numeric" label={VENUE_COPY.capacityLabel} defaultValue={initial.capacity} error={errors.capacity} />
        <TextField
          name="address"
          maxLength={VENUE_LIMITS.addressMaxLength}
          label={VENUE_COPY.addressLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.address}
          error={errors.address}
        />
      </div>
      <TextField
        name="website"
        type="url"
        maxLength={VENUE_LIMITS.websiteMaxLength}
        label={VENUE_COPY.websiteLabel}
        labelAside={FORM_COPY.optional}
        defaultValue={initial.website}
        error={errors.website}
      />
      <TextArea
        name="notes"
        rows={PROFILE_TEXTAREA_ROWS.memberBio}
        maxLength={VENUE_LIMITS.notesMaxLength}
        label={VENUE_COPY.notesLabel}
        labelAside={FORM_COPY.optional}
        placeholder={VENUE_COPY.notesPlaceholder}
        defaultValue={initial.notes}
        error={errors.notes}
      />
      {state.formError && <Notice tone="danger">{state.formError}</Notice>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          {FORM_COPY.cancel}
        </Button>
        <Button type="submit" disabled={pending} className="sm:min-w-28">
          {pending ? <ThreeDotLoader className="text-on-purple" label={FORM_COPY.saving} /> : FORM_COPY.save}
        </Button>
      </div>
    </form>
  );
}
