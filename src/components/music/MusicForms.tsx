'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, type ReactNode } from 'react';
import { FORM_COPY, MANUAL_STAT_COPY, RELEASE_COPY, TRACK_COPY } from '@config/copy';
import {
  DEFAULT_CURRENCY,
  RELEASE_FORM_LIMITS,
  RELEASE_ROUTE_PREFIX,
  RELEASE_TYPES,
  STAT_PLATFORMS,
  TRACK_FORM_LIMITS,
} from '@config/music';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import type { ReleaseType } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { formatDuration } from '@/lib/format';
import { saveManualStatAction, saveReleaseAction, saveTrackAction } from '@/server/music/actions';
import type { ManualStatState, ReleaseFormState, TrackFormState } from '@/server/music/schema';

function FormButtons({ pending, onCancel }: { pending: boolean; onCancel: () => void }) {
  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Button variant="ghost" onClick={onCancel}>
        {FORM_COPY.cancel}
      </Button>
      <Button type="submit" disabled={pending} className="sm:min-w-28">
        {pending ? <ThreeDotLoader className="text-on-purple" label={FORM_COPY.saving} /> : FORM_COPY.save}
      </Button>
    </div>
  );
}

function FormShell({
  action,
  children,
  formError,
}: {
  action: (formData: FormData) => void;
  children: ReactNode;
  formError?: string;
}) {
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {children}
      {formError && <Notice tone="danger">{formError}</Notice>}
    </form>
  );
}

export type ReleaseFormValues = {
  id: string;
  title: string;
  type: ReleaseType;
  releaseDate: string | null;
  upc: string | null;
  label: string | null;
  notes: string | null;
};

const releaseTypeOptions: SelectOption[] = RELEASE_TYPES.map((t) => ({ value: t.id, label: t.label }));

/** Add or edit a release. A new release opens its page after saving. */
export function ReleaseForm({
  bandId,
  release,
  onDone,
}: {
  bandId: string;
  release: ReleaseFormValues | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveReleaseAction, {} as ReleaseFormState);
  const values = state.values ?? {
    title: release?.title ?? '',
    type: release?.type ?? RELEASE_TYPES[0]!.id,
    releaseDate: release?.releaseDate ?? '',
    upc: release?.upc ?? '',
    label: release?.label ?? '',
    notes: release?.notes ?? '',
  };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (!state.savedAt) return;
    onDone();
    if (!release && state.releaseId) router.push(`${RELEASE_ROUTE_PREFIX}/${state.releaseId}`);
  }, [state.savedAt, state.releaseId, release, onDone, router]);

  return (
    <FormShell action={formAction} formError={state.formError}>
      <input type="hidden" name="bandId" value={bandId} />
      {release && <input type="hidden" name="releaseId" value={release.id} />}
      <TextField
        name="title"
        required
        autoFocus
        maxLength={RELEASE_FORM_LIMITS.titleMaxLength}
        label={RELEASE_COPY.titleLabel}
        defaultValue={values.title}
        error={errors.title}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField name="type" label={RELEASE_COPY.typeLabel} options={releaseTypeOptions} defaultValue={values.type} error={errors.type} />
        <TextField
          name="releaseDate"
          type="date"
          label={RELEASE_COPY.dateLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={values.releaseDate}
          error={errors.releaseDate}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="upc"
          inputMode="numeric"
          label={RELEASE_COPY.upcLabel}
          labelAside={FORM_COPY.optional}
          placeholder={RELEASE_COPY.upcPlaceholder}
          defaultValue={values.upc}
          error={errors.upc}
        />
        <TextField
          name="label"
          maxLength={RELEASE_FORM_LIMITS.labelMaxLength}
          label={RELEASE_COPY.labelLabel}
          labelAside={FORM_COPY.optional}
          placeholder={RELEASE_COPY.labelPlaceholder}
          defaultValue={values.label}
          error={errors.label}
        />
      </div>
      <TextArea
        name="notes"
        rows={PROFILE_TEXTAREA_ROWS.memberBio}
        maxLength={RELEASE_FORM_LIMITS.notesMaxLength}
        label={RELEASE_COPY.notesLabel}
        labelAside={FORM_COPY.optional}
        placeholder={RELEASE_COPY.notesPlaceholder}
        defaultValue={values.notes}
        error={errors.notes}
      />
      <FormButtons pending={pending} onCancel={onDone} />
    </FormShell>
  );
}

export type TrackFormValues = {
  id: string;
  title: string;
  isrc: string | null;
  durationSec: number | null;
  releaseId: string | null;
};

/**
 * Add or edit a track. Pass `releaseOptions` to let the user pick (or change) the release;
 * otherwise the track stays on `releaseId`.
 */
export function TrackForm({
  bandId,
  track,
  releaseId,
  releaseOptions,
  onDone,
}: {
  bandId: string;
  track: TrackFormValues | null;
  releaseId: string | null;
  releaseOptions?: SelectOption[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveTrackAction, {} as TrackFormState);
  const values = state.values ?? {
    title: track?.title ?? '',
    isrc: track?.isrc ?? '',
    duration: track?.durationSec ? formatDuration(track.durationSec) : '',
    releaseId: track?.releaseId ?? releaseId ?? '',
  };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  return (
    <FormShell action={formAction} formError={state.formError}>
      <input type="hidden" name="bandId" value={bandId} />
      {track && <input type="hidden" name="trackId" value={track.id} />}
      {!releaseOptions && <input type="hidden" name="releaseId" value={values.releaseId} />}
      <TextField
        name="title"
        required
        autoFocus
        maxLength={TRACK_FORM_LIMITS.titleMaxLength}
        label={TRACK_COPY.titleLabel}
        defaultValue={values.title}
        error={errors.title}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="isrc"
          label={TRACK_COPY.isrcLabel}
          labelAside={FORM_COPY.optional}
          placeholder={TRACK_COPY.isrcPlaceholder}
          hint={TRACK_COPY.isrcHint}
          defaultValue={values.isrc}
          error={errors.isrc}
        />
        <TextField
          name="duration"
          inputMode="numeric"
          label={TRACK_COPY.durationLabel}
          labelAside={FORM_COPY.optional}
          placeholder={TRACK_COPY.durationPlaceholder}
          defaultValue={values.duration}
          error={errors.duration}
        />
      </div>
      {releaseOptions && (
        <SelectField
          name="releaseId"
          label={TRACK_COPY.releaseLabel}
          options={[{ value: '', label: TRACK_COPY.noRelease }, ...releaseOptions]}
          defaultValue={values.releaseId}
          error={errors.releaseId}
        />
      )}
      <FormButtons pending={pending} onCancel={onDone} />
    </FormShell>
  );
}

const platformOptions: SelectOption[] = STAT_PLATFORMS.map((p) => ({ value: p.id, label: p.label }));

/** "2026-03" for the current month (in the viewer's time zone). */
function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Hand-entered numbers for one track, platform, and month. */
export function ManualStatForm({ bandId, trackId, onDone }: { bandId: string; trackId: string; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(saveManualStatAction, {} as ManualStatState);
  const values = state.values ?? { platform: STAT_PLATFORMS[0].id, month: currentMonth(), streams: '', sales: '', revenue: '' };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  return (
    <FormShell action={formAction} formError={state.formError}>
      <input type="hidden" name="bandId" value={bandId} />
      <input type="hidden" name="trackId" value={trackId} />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField name="platform" label={MANUAL_STAT_COPY.platformLabel} options={platformOptions} defaultValue={values.platform} error={errors.platform} />
        <TextField name="month" type="month" required label={MANUAL_STAT_COPY.monthLabel} defaultValue={values.month} error={errors.month} />
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField name="streams" inputMode="numeric" label={MANUAL_STAT_COPY.streamsLabel} labelAside={FORM_COPY.optional} defaultValue={values.streams} error={errors.streams} />
        <TextField name="sales" inputMode="numeric" label={MANUAL_STAT_COPY.salesLabel} labelAside={FORM_COPY.optional} defaultValue={values.sales} error={errors.sales} />
        <TextField
          name="revenue"
          inputMode="decimal"
          label={MANUAL_STAT_COPY.revenueLabel(DEFAULT_CURRENCY)}
          labelAside={FORM_COPY.optional}
          defaultValue={values.revenue}
          error={errors.revenue}
        />
      </div>
      <FormButtons pending={pending} onCancel={onDone} />
    </FormShell>
  );
}
