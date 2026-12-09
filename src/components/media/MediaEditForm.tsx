'use client';

import { useActionState, useEffect } from 'react';
import { FORM_COPY, MEDIA_COPY } from '@config/copy';
import { MEDIA_FORM_LIMITS, MEDIA_TAG_SEPARATOR } from '@config/media';
import { Button } from '@/components/ui/Button';
import { fieldControlClasses, fieldLabelClasses } from '@/components/ui/fieldStyles';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { kindOptionsFor } from '@/lib/media';
import { updateMediaAction } from '@/server/media/actions';
import type { MediaEditState } from '@/server/media/schema';
import type { MediaItem } from '@/server/profile/queries';

/** Edit a file's type (photo/logo), caption, tags, and press-kit inclusion. */
export function MediaEditForm({ bandId, item, onDone }: { bandId: string; item: MediaItem; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(updateMediaAction, {} as MediaEditState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {
    kind: item.kind,
    caption: item.caption ?? '',
    tags: item.tags.join(`${MEDIA_TAG_SEPARATOR} `),
    inEpk: item.inEpk ? 'on' : '',
  };
  const kindOptions = kindOptionsFor(item.kind, item.contentType);

  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      <input type="hidden" name="assetId" value={item.id} />
      <p className="truncate text-sm text-fg-muted">{item.fileName}</p>

      {kindOptions.length > 1 ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="media-kind" className={fieldLabelClasses}>
            {MEDIA_COPY.kindLabel}
          </label>
          <select id="media-kind" name="kind" defaultValue={values.kind} className={fieldControlClasses(false, 'h-11')}>
            {kindOptions.map((kind) => (
              <option key={kind} value={kind}>
                {MEDIA_COPY.kindLabels[kind]}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="kind" value={item.kind} />
      )}

      <TextField
        name="caption"
        maxLength={MEDIA_FORM_LIMITS.captionMaxLength}
        label={MEDIA_COPY.captionLabel}
        labelAside={FORM_COPY.optional}
        placeholder={MEDIA_COPY.captionPlaceholder}
        defaultValue={values.caption}
        error={errors.caption}
      />
      <TextField
        name="tags"
        label={MEDIA_COPY.tagsLabel}
        labelAside={FORM_COPY.optional}
        placeholder={MEDIA_COPY.tagsPlaceholder}
        hint={MEDIA_COPY.tagsHint}
        defaultValue={values.tags}
        error={errors.tags}
      />
      <label className="flex cursor-pointer items-start gap-3 rounded-control border border-line p-3.5">
        <input
          type="checkbox"
          name="inEpk"
          defaultChecked={values.inEpk !== ''}
          className="mt-0.5 size-4 shrink-0 cursor-pointer accent-purple"
        />
        <span>
          <span className="block text-sm font-medium">{MEDIA_COPY.inEpkLabel}</span>
          <span className="block text-xs text-fg-subtle">{MEDIA_COPY.inEpkHint}</span>
        </span>
      </label>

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
