'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { ONBOARDING_COPY } from '@config/copy';
import { BAND_FORM_LIMITS } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { createBandAction } from '@/server/bands/actions';
import type { CreateBandFormState } from '@/server/bands/schema';

const INITIAL_STATE: CreateBandFormState = {};

/** Onboarding form: band name (required), location and genres (optional). */
export function CreateBandForm({ cancelHref }: { cancelHref?: string }) {
  const [state, formAction, pending] = useActionState(createBandAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <TextField
        name="name"
        required
        autoFocus
        maxLength={BAND_FORM_LIMITS.nameMaxLength}
        label={ONBOARDING_COPY.nameLabel}
        placeholder={ONBOARDING_COPY.namePlaceholder}
        defaultValue={state.values?.name}
        error={state.fieldErrors?.name}
      />
      <TextField
        name="location"
        autoComplete="address-level2"
        maxLength={BAND_FORM_LIMITS.locationMaxLength}
        label={ONBOARDING_COPY.locationLabel}
        labelAside={ONBOARDING_COPY.optional}
        placeholder={ONBOARDING_COPY.locationPlaceholder}
        defaultValue={state.values?.location}
        error={state.fieldErrors?.location}
      />
      <TextField
        name="genres"
        label={ONBOARDING_COPY.genresLabel}
        labelAside={ONBOARDING_COPY.optional}
        placeholder={ONBOARDING_COPY.genresPlaceholder}
        hint={ONBOARDING_COPY.genresHint}
        defaultValue={state.values?.genres}
        error={state.fieldErrors?.genres}
      />

      {state.formError && (
        <p role="alert" className="rounded-control bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {state.formError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {cancelHref && (
          <Link href={cancelHref} className={buttonClasses('ghost', 'lg')}>
            {ONBOARDING_COPY.cancel}
          </Link>
        )}
        <Button type="submit" size="lg" disabled={pending} className="sm:min-w-40">
          {pending ? (
            <>
              <ThreeDotLoader className="text-on-purple" label={ONBOARDING_COPY.submitting} />
              {ONBOARDING_COPY.submitting}
            </>
          ) : (
            ONBOARDING_COPY.submit
          )}
        </Button>
      </div>
    </form>
  );
}
