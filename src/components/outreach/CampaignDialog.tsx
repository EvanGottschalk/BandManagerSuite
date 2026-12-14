'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import { CAMPAIGN_COPY, FORM_COPY } from '@config/copy';
import { CAMPAIGN_GOALS, CAMPAIGN_ROUTE_PREFIX, OUTREACH_LIMITS } from '@config/outreach';
import type { CampaignGoal } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { saveCampaignAction } from '@/server/outreach/actions';
import type { CampaignSummary } from '@/server/outreach/queries';
import type { CampaignFormState } from '@/server/outreach/schema';

export type CampaignLinkOptions = { releases: SelectOption[]; gigs: SelectOption[] };
export type CampaignDialogTarget =
  | { campaign: CampaignSummary }
  | { campaign: null; goal?: CampaignGoal; releaseId?: string; gigId?: string }
  | null;

/** Add or edit a campaign. A new one opens its page after saving. */
export function CampaignDialog({
  bandId,
  target,
  links,
  onClose,
}: {
  bandId: string;
  target: CampaignDialogTarget;
  links: CampaignLinkOptions;
  onClose: () => void;
}) {
  if (!target) return null;
  return (
    <Modal open onOpenChange={(open) => !open && onClose()} title={target.campaign ? CAMPAIGN_COPY.dialogEditTitle : CAMPAIGN_COPY.dialogAddTitle}>
      <CampaignForm bandId={bandId} target={target} links={links} onClose={onClose} />
    </Modal>
  );
}

function CampaignForm({
  bandId,
  target,
  links,
  onClose,
}: {
  bandId: string;
  target: NonNullable<CampaignDialogTarget>;
  links: CampaignLinkOptions;
  onClose: () => void;
}) {
  const router = useRouter();
  const campaign = target.campaign;
  const [state, formAction, pending] = useActionState(saveCampaignAction, {} as CampaignFormState);
  const initial = state.values ?? {
    name: campaign?.name ?? '',
    goal: campaign?.goal ?? (target.campaign === null ? target.goal : undefined) ?? 'release',
    releaseId: campaign?.releaseId ?? (target.campaign === null ? target.releaseId : undefined) ?? '',
    gigId: campaign?.gigId ?? (target.campaign === null ? target.gigId : undefined) ?? '',
    brief: campaign?.brief ?? '',
    startDate: campaign?.startDate ?? '',
    endDate: campaign?.endDate ?? '',
  };
  const [goal, setGoal] = useState(initial.goal);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (!state.savedAt) return;
    onClose();
    if (!campaign && state.campaignId) router.push(`${CAMPAIGN_ROUTE_PREFIX}/${state.campaignId}`);
  }, [state.savedAt, state.campaignId, campaign, onClose, router]);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {campaign && <input type="hidden" name="campaignId" value={campaign.id} />}
      <TextField
        name="name"
        required
        autoFocus
        maxLength={OUTREACH_LIMITS.campaignNameMaxLength}
        label={CAMPAIGN_COPY.nameLabel}
        placeholder={CAMPAIGN_COPY.namePlaceholder}
        defaultValue={initial.name}
        error={errors.name}
      />
      <SelectField
        name="goal"
        label={CAMPAIGN_COPY.goalLabel}
        options={CAMPAIGN_GOALS.map((g) => ({ value: g.id, label: g.label }))}
        value={goal}
        onChange={(e) => setGoal(e.target.value as CampaignGoal)}
        hint={CAMPAIGN_GOALS.find((g) => g.id === goal)?.hint}
        error={errors.goal}
      />
      {goal === 'release' &&
        (links.releases.length ? (
          <SelectField
            name="releaseId"
            label={CAMPAIGN_COPY.releaseLabel}
            options={[{ value: '', label: CAMPAIGN_COPY.pickRelease }, ...links.releases]}
            defaultValue={initial.releaseId}
            error={errors.releaseId}
          />
        ) : (
          <Notice tone="info">{CAMPAIGN_COPY.noReleases}</Notice>
        ))}
      {goal === 'gig' &&
        (links.gigs.length ? (
          <SelectField
            name="gigId"
            label={CAMPAIGN_COPY.gigLabel}
            options={[{ value: '', label: CAMPAIGN_COPY.pickGig }, ...links.gigs]}
            defaultValue={initial.gigId}
            error={errors.gigId}
          />
        ) : (
          <Notice tone="info">{CAMPAIGN_COPY.noGigs}</Notice>
        ))}
      <TextArea
        name="brief"
        rows={PROFILE_TEXTAREA_ROWS.memberBio}
        maxLength={OUTREACH_LIMITS.briefMaxLength}
        label={CAMPAIGN_COPY.briefLabel}
        labelAside={FORM_COPY.optional}
        hint={CAMPAIGN_COPY.briefHint}
        placeholder={CAMPAIGN_COPY.briefPlaceholder}
        defaultValue={initial.brief}
        error={errors.brief}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="startDate"
          type="date"
          label={CAMPAIGN_COPY.startLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.startDate}
          error={errors.startDate}
        />
        <TextField
          name="endDate"
          type="date"
          label={CAMPAIGN_COPY.endLabel}
          labelAside={FORM_COPY.optional}
          defaultValue={initial.endDate}
          error={errors.endDate}
        />
      </div>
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
