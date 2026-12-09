'use client';

import { useActionState, useState, type ReactNode } from 'react';
import { LINK_PLATFORMS, PROFILE_FORM_LIMITS, PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import { BIO_AI_COPY, FORM_COPY, PROFILE_COPY } from '@config/copy';
import { BAND_FORM_LIMITS } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { linkFieldName } from '@/lib/profile/links';
import { saveProfileAction } from '@/server/profile/actions';
import type { ProfileFormState, ProfileFormValues } from '@/server/profile/schema';
import { BioField } from './BioField';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="mb-5 text-lg font-semibold italic tracking-tight">{title}</h2>
      <div className="flex flex-col gap-5">{children}</div>
    </Card>
  );
}

/** The Band Profile details form. Viewers see it read-only. */
export function ProfileForm({
  bandId,
  initialValues,
  readOnly,
}: {
  bandId: string;
  initialValues: ProfileFormValues;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveProfileAction, {} as ProfileFormState);
  const values = state.values ?? initialValues;
  const errors = state.fieldErrors ?? {};
  const [bioShort, setBioShort] = useState(initialValues.bioShort ?? '');
  const [bioLong, setBioLong] = useState(initialValues.bioLong ?? '');

  // Shared props for plain text inputs; React resets uncontrolled fields to these after each submit.
  const field = (name: string) => ({
    name,
    defaultValue: values[name] ?? '',
    error: errors[name],
    readOnly,
  });

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {readOnly && <Notice tone="info">{FORM_COPY.readOnly}</Notice>}

      <Section title={PROFILE_COPY.basicsHeading}>
        <TextField
          {...field('name')}
          required
          maxLength={BAND_FORM_LIMITS.nameMaxLength}
          label={PROFILE_COPY.nameLabel}
        />
        <TextField
          {...field('tagline')}
          maxLength={PROFILE_FORM_LIMITS.taglineMaxLength}
          label={PROFILE_COPY.taglineLabel}
          labelAside={FORM_COPY.optional}
          placeholder={PROFILE_COPY.taglinePlaceholder}
        />
        <div className="grid gap-5 sm:grid-cols-[1fr_10rem]">
          <TextField
            {...field('location')}
            autoComplete="address-level2"
            maxLength={BAND_FORM_LIMITS.locationMaxLength}
            label={PROFILE_COPY.locationLabel}
            placeholder={PROFILE_COPY.locationPlaceholder}
          />
          <TextField
            {...field('formedYear')}
            inputMode="numeric"
            label={PROFILE_COPY.formedYearLabel}
            placeholder={PROFILE_COPY.formedYearPlaceholder}
          />
        </div>
        <TextField
          {...field('genres')}
          label={PROFILE_COPY.genresLabel}
          placeholder={PROFILE_COPY.genresPlaceholder}
          hint={PROFILE_COPY.genresHint}
        />
      </Section>

      <Section title={PROFILE_COPY.bioHeading}>
        {!readOnly && <p className="-mt-2 text-sm text-fg-muted">{BIO_AI_COPY.hint}</p>}
        <BioField
          bandId={bandId}
          length="short"
          name="bioShort"
          label={PROFILE_COPY.bioShortLabel}
          hint={PROFILE_COPY.bioShortHint}
          rows={PROFILE_TEXTAREA_ROWS.bioShort}
          maxLength={PROFILE_FORM_LIMITS.bioShortMaxLength}
          value={bioShort}
          onChange={setBioShort}
          error={errors.bioShort}
          readOnly={readOnly}
        />
        <BioField
          bandId={bandId}
          length="long"
          name="bioLong"
          label={PROFILE_COPY.bioLongLabel}
          hint={PROFILE_COPY.bioLongHint}
          rows={PROFILE_TEXTAREA_ROWS.bioLong}
          maxLength={PROFILE_FORM_LIMITS.bioLongMaxLength}
          value={bioLong}
          onChange={setBioLong}
          error={errors.bioLong}
          readOnly={readOnly}
        />
      </Section>

      <Section title={PROFILE_COPY.storyHeading}>
        <TextArea
          {...field('influences')}
          rows={PROFILE_TEXTAREA_ROWS.influences}
          maxLength={PROFILE_FORM_LIMITS.influencesMaxLength}
          label={PROFILE_COPY.influencesLabel}
          placeholder={PROFILE_COPY.influencesPlaceholder}
        />
        <TextArea
          {...field('goals')}
          rows={PROFILE_TEXTAREA_ROWS.goals}
          maxLength={PROFILE_FORM_LIMITS.goalsMaxLength}
          label={PROFILE_COPY.goalsLabel}
          placeholder={PROFILE_COPY.goalsPlaceholder}
          hint={PROFILE_COPY.goalsHint}
        />
      </Section>

      <Section title={PROFILE_COPY.contactHeading}>
        <TextField
          {...field('contactEmail')}
          type="email"
          autoComplete="email"
          maxLength={PROFILE_FORM_LIMITS.emailMaxLength}
          label={PROFILE_COPY.contactEmailLabel}
          placeholder={PROFILE_COPY.contactEmailPlaceholder}
          hint={PROFILE_COPY.contactEmailHint}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          {LINK_PLATFORMS.map((platform) => (
            <TextField
              key={platform.id}
              {...field(linkFieldName(platform.id))}
              type="url"
              inputMode="url"
              maxLength={PROFILE_FORM_LIMITS.urlMaxLength}
              label={platform.label}
              placeholder={platform.placeholder}
            />
          ))}
        </div>
      </Section>

      {!readOnly && (
        <div className="sticky bottom-[calc(var(--bms-mobile-tab-bar-height)+env(safe-area-inset-bottom)+0.75rem)] z-10 lg:bottom-4">
          <div className="flex flex-col gap-3 rounded-card border border-line bg-surface/90 p-3 backdrop-blur-md sm:flex-row sm:items-center sm:justify-end">
            {state.formError && <Notice tone="danger" className="sm:mr-auto">{state.formError}</Notice>}
            {Object.keys(errors).length > 0 && !state.formError && (
              <Notice tone="danger" className="sm:mr-auto">{Object.values(errors)[0]}</Notice>
            )}
            {state.savedAt && !pending && (
              <Notice tone="success" className="sm:mr-auto">{FORM_COPY.saved}</Notice>
            )}
            <Button type="submit" disabled={pending} className="sm:min-w-36">
              {pending ? (
                <>
                  <ThreeDotLoader className="text-on-purple" label={FORM_COPY.saving} />
                  {FORM_COPY.saving}
                </>
              ) : (
                PROFILE_COPY.save
              )}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
