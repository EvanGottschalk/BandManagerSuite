'use client';

import { useActionState, useEffect, useState, type ReactNode } from 'react';
import { FORM_COPY, GIG_COPY } from '@config/copy';
import { BASE_CURRENCY, CURRENCIES } from '@config/finance';
import { GIG_BILLINGS, GIG_DEAL_TYPES, GIG_DEFAULTS, GIG_LIMITS, GIG_STATUSES, NEW_VENUE_OPTION, VENUE_LIMITS } from '@config/gigs';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import type { GigDealType } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { dealInfo } from '@/lib/gigs/gigs';
import { saveGigAction } from '@/server/gigs/actions';
import type { BookingContactOption, GigView, VenueOption } from '@/server/gigs/queries';
import type { GigFormState } from '@/server/gigs/schema';

/** Today in the viewer's time zone, as YYYY-MM-DD. */
function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const text = (value: number | string | null | undefined) => (value === null || value === undefined ? '' : String(value));
const currencyOptions: SelectOption[] = CURRENCIES.map((c) => ({ value: c, label: c }));

/** Add or edit a gig: the show, schedule, deal, and turnout. A new venue can be typed inline. */
export function GigForm({
  bandId,
  gig,
  venues,
  contacts,
  defaults,
  onSaved,
  onCancel,
}: {
  bandId: string;
  gig: GigView | null;
  venues: VenueOption[];
  contacts: BookingContactOption[];
  defaults?: { date?: string; venueId?: string };
  onSaved: (gigId: string) => void;
  onCancel: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveGigAction, {} as GigFormState);
  const initial = state.values ?? {
    title: text(gig?.title),
    date: gig?.date ?? defaults?.date ?? today(),
    status: gig?.status ?? GIG_DEFAULTS.status,
    billing: gig?.billing ?? GIG_DEFAULTS.billing,
    venueId: gig?.venueId ?? defaults?.venueId ?? (venues.length ? '' : NEW_VENUE_OPTION),
    newVenueName: '',
    newVenueCity: '',
    bookingContactId: gig?.bookingContact?.id ?? '',
    loadIn: text(gig?.loadIn),
    doors: text(gig?.doors),
    setTime: text(gig?.setTime),
    setLengthMin: text(gig?.setLengthMin),
    dealType: gig?.dealType ?? GIG_DEFAULTS.dealType,
    fee: text(gig?.fee),
    dealPercent: text(gig?.dealPercent),
    ticketPrice: text(gig?.ticketPrice),
    currency: gig?.currency ?? BASE_CURRENCY,
    capacity: text(gig?.gigCapacity),
    ticketsSold: text(gig?.ticketsSold),
    notes: text(gig?.notes),
  };
  const errors = state.fieldErrors ?? {};

  // Fields that change what else the form shows are controlled.
  const [venueId, setVenueId] = useState(initial.venueId);
  const [dealType, setDealType] = useState<GigDealType>(initial.dealType as GigDealType);
  const [contactId, setContactId] = useState(initial.bookingContactId);

  useEffect(() => {
    if (state.savedAt && state.gigId) onSaved(state.gigId);
  }, [state.savedAt, state.gigId, onSaved]);

  const deal = dealInfo(dealType);
  const venue = venues.find((v) => v.id === venueId) ?? null;
  // The chosen venue's contacts first, then contacts not tied to a venue (and the current one).
  const contactChoices = contacts.filter(
    (c) => c.id === contactId || !venue || c.venueId === venue.id || c.venueId === null,
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {gig && <input type="hidden" name="gigId" value={gig.id} />}

      <Section legend={GIG_COPY.sections.basics}>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField name="date" type="date" required label={GIG_COPY.dateLabel} defaultValue={initial.date} error={errors.date} />
          <SelectField
            name="status"
            label={GIG_COPY.statusLabel}
            options={GIG_STATUSES.map((s) => ({ value: s.id, label: s.label }))}
            defaultValue={initial.status}
            error={errors.status}
          />
        </div>
        <SelectField
          name="venueId"
          label={GIG_COPY.venueLabel}
          options={[
            { value: '', label: GIG_COPY.noVenue },
            ...venues.map((v) => ({ value: v.id, label: v.city ? GIG_COPY.optionLabel(v.name, v.city) : v.name })),
            { value: NEW_VENUE_OPTION, label: GIG_COPY.newVenueOption },
          ]}
          value={venueId}
          onChange={(e) => setVenueId(e.target.value)}
          error={errors.venueId}
        />
        {venueId === NEW_VENUE_OPTION && (
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              name="newVenueName"
              required
              maxLength={VENUE_LIMITS.nameMaxLength}
              label={GIG_COPY.newVenueName}
              defaultValue={initial.newVenueName}
              error={errors.newVenueName}
            />
            <TextField
              name="newVenueCity"
              maxLength={VENUE_LIMITS.cityMaxLength}
              label={GIG_COPY.newVenueCity}
              labelAside={FORM_COPY.optional}
              defaultValue={initial.newVenueCity}
              error={errors.newVenueCity}
            />
          </div>
        )}
        <TextField
          name="title"
          maxLength={GIG_LIMITS.titleMaxLength}
          label={GIG_COPY.titleLabel}
          labelAside={FORM_COPY.optional}
          placeholder={GIG_COPY.titlePlaceholder}
          hint={GIG_COPY.titleHint}
          defaultValue={initial.title}
          error={errors.title}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            name="billing"
            label={GIG_COPY.billingLabel}
            options={GIG_BILLINGS.map((b) => ({ value: b.id, label: b.label }))}
            defaultValue={initial.billing}
            error={errors.billing}
          />
          <SelectField
            name="bookingContactId"
            label={GIG_COPY.contactLabel}
            labelAside={FORM_COPY.optional}
            options={[
              { value: '', label: GIG_COPY.noContact },
              ...contactChoices.map((c) => ({ value: c.id, label: GIG_COPY.contactOption(c.name, c.organization) })),
            ]}
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            error={errors.bookingContactId}
          />
        </div>
      </Section>

      <Section legend={GIG_COPY.sections.schedule}>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <TextField name="loadIn" type="time" label={GIG_COPY.loadInLabel} defaultValue={initial.loadIn} error={errors.loadIn} />
          <TextField name="doors" type="time" label={GIG_COPY.doorsLabel} defaultValue={initial.doors} error={errors.doors} />
          <TextField name="setTime" type="time" label={GIG_COPY.setTimeLabel} defaultValue={initial.setTime} error={errors.setTime} />
          <TextField
            name="setLengthMin"
            inputMode="numeric"
            label={GIG_COPY.setLengthLabel}
            defaultValue={initial.setLengthMin}
            error={errors.setLengthMin}
          />
        </div>
      </Section>

      <Section legend={GIG_COPY.sections.deal}>
        <SelectField
          name="dealType"
          label={GIG_COPY.dealTypeLabel}
          options={GIG_DEAL_TYPES.map((d) => ({ value: d.id, label: d.label }))}
          value={dealType}
          onChange={(e) => setDealType(e.target.value as GigDealType)}
          hint={deal.hint}
          error={errors.dealType}
        />
        <div className="grid gap-5 sm:grid-cols-[1fr_1fr_7rem]">
          {deal.fee && (
            <TextField name="fee" inputMode="decimal" label={GIG_COPY.feeLabel} defaultValue={initial.fee} error={errors.fee} />
          )}
          {deal.percent && (
            <TextField
              name="dealPercent"
              inputMode="numeric"
              label={GIG_COPY.percentLabel}
              defaultValue={initial.dealPercent}
              error={errors.dealPercent}
            />
          )}
          <TextField
            name="ticketPrice"
            inputMode="decimal"
            label={GIG_COPY.ticketPriceLabel}
            labelAside={FORM_COPY.optional}
            defaultValue={initial.ticketPrice}
            error={errors.ticketPrice}
          />
          <SelectField
            name="currency"
            label={GIG_COPY.currencyLabel}
            options={currencyOptions}
            defaultValue={initial.currency}
            error={errors.currency}
          />
        </div>
      </Section>

      <Section legend={GIG_COPY.sections.after}>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            name="capacity"
            inputMode="numeric"
            label={GIG_COPY.capacityLabel}
            labelAside={FORM_COPY.optional}
            hint={GIG_COPY.capacityHint(venue?.capacity ?? null)}
            defaultValue={initial.capacity}
            error={errors.capacity}
          />
          <TextField
            name="ticketsSold"
            inputMode="numeric"
            label={GIG_COPY.ticketsSoldLabel}
            labelAside={FORM_COPY.optional}
            defaultValue={initial.ticketsSold}
            error={errors.ticketsSold}
          />
        </div>
        <TextArea
          name="notes"
          rows={PROFILE_TEXTAREA_ROWS.memberBio}
          maxLength={GIG_LIMITS.notesMaxLength}
          label={GIG_COPY.notesLabel}
          labelAside={FORM_COPY.optional}
          placeholder={GIG_COPY.notesPlaceholder}
          defaultValue={initial.notes}
          error={errors.notes}
        />
      </Section>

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

function Section({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-5">
      <legend className="mb-3 text-xs font-semibold tracking-wide text-fg-subtle uppercase">{legend}</legend>
      {children}
    </fieldset>
  );
}
