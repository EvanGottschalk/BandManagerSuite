'use client';

import { Check, Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { BAND_SETTINGS_COPY, FORM_COPY, SETTINGS_COPY, SHELL_COPY } from '@config/copy';
import { MEMBERSHIP_ROLES } from '@config/settings';
import { BAND_FORM_LIMITS, ICON_SIZE } from '@config/ui_config';
import type { MembershipRole } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { ToneChip } from '@/components/ui/ToneChip';
import { formatDay } from '@/lib/format';
import {
  changeRoleAction,
  createInviteAction,
  deleteBandAction,
  leaveBandAction,
  removeMemberAction,
  renameBandAction,
  revokeInviteAction,
} from '@/server/settings/actions';
import type { InviteRow, MemberRow } from '@/server/settings/queries';
import { ConfirmButton } from './ConfirmButton';
import { SettingsCard } from './SettingsCard';

const ROLE_OPTIONS = MEMBERSHIP_ROLES.map((r) => ({ value: r.id, label: r.label }));

/** Settings → Band & members. Owners manage everything; others see the list and can leave. */
export function BandSettingsView({
  bandId,
  bandName,
  userId,
  role,
  members,
  invites,
  emailOn,
}: {
  bandId: string;
  bandName: string;
  userId: string;
  role: MembershipRole;
  members: MemberRow[];
  invites: InviteRow[];
  emailOn: boolean;
}) {
  const router = useRouter();
  const owner = role === 'owner';
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  /** Runs an action; shows its error, or refreshes the page data. */
  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
      else (after ?? (() => router.refresh()))();
    });
  }

  return (
    <>
      <BandNameCard bandId={bandId} bandName={bandName} owner={owner} />

      <SettingsCard title={BAND_SETTINGS_COPY.membersTitle} description={BAND_SETTINGS_COPY.membersBody}>
        {error && <Notice tone="danger">{error}</Notice>}
        <ul className="flex flex-col divide-y divide-line">
          {members.map((m) => {
            const display = m.name || m.email || '';
            const self = m.userId === userId;
            return (
              <li key={m.membershipId} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span
                  aria-hidden
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-raised text-sm font-bold"
                >
                  {display.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-medium">
                    {display}
                    {self && <ToneChip tone="accent" label={SETTINGS_COPY.you} />}
                  </p>
                  <p className="truncate text-sm text-fg-muted">
                    {m.name && m.email ? `${m.email} · ` : ''}
                    {BAND_SETTINGS_COPY.joined(formatDay(new Date(m.joinedAt)))}
                  </p>
                </div>
                {owner ? (
                  <SelectField
                    label={BAND_SETTINGS_COPY.roleLabel(display)}
                    hideLabel
                    options={ROLE_OPTIONS}
                    value={m.role}
                    disabled={pending}
                    onChange={(e) => run(() => changeRoleAction(bandId, m.membershipId, e.target.value))}
                    className="w-36"
                  />
                ) : (
                  <ToneChip tone="muted" label={SHELL_COPY.roleLabels[m.role]} />
                )}
                {self ? (
                  members.length > 1 && (
                    <ConfirmButton
                      label={BAND_SETTINGS_COPY.leave}
                      question={BAND_SETTINGS_COPY.confirmLeave}
                      confirmLabel={BAND_SETTINGS_COPY.confirmLeaveButton}
                      cancelLabel={BAND_SETTINGS_COPY.cancel}
                      disabled={pending}
                      onConfirm={() => run(() => leaveBandAction(bandId))}
                    />
                  )
                ) : (
                  owner && (
                    <ConfirmButton
                      label={BAND_SETTINGS_COPY.remove}
                      question={BAND_SETTINGS_COPY.confirmRemove(display)}
                      confirmLabel={BAND_SETTINGS_COPY.confirmRemoveButton}
                      cancelLabel={BAND_SETTINGS_COPY.cancel}
                      disabled={pending}
                      onConfirm={() => run(() => removeMemberAction(bandId, m.membershipId))}
                    />
                  )
                )}
              </li>
            );
          })}
        </ul>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-fg-muted hover:text-fg">{BAND_SETTINGS_COPY.roleHelpTitle}</summary>
          <dl className="mt-2 flex flex-col gap-1.5">
            {MEMBERSHIP_ROLES.map((r) => (
              <div key={r.id} className="flex gap-2">
                <dt className="w-16 shrink-0 font-medium">{r.label}</dt>
                <dd className="text-fg-muted">{r.hint}</dd>
              </div>
            ))}
          </dl>
        </details>
      </SettingsCard>

      {owner && <InvitesCard bandId={bandId} invites={invites} emailOn={emailOn} />}

      {owner && <DeleteBandCard bandId={bandId} bandName={bandName} />}
    </>
  );
}

function BandNameCard({ bandId, bandName, owner }: { bandId: string; bandName: string; owner: boolean }) {
  const [draft, setDraft] = useState(bandName);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    setStatus(null);
    startTransition(async () => {
      const result = await renameBandAction(bandId, draft);
      setStatus(result.ok ? { tone: 'success', text: FORM_COPY.saved } : { tone: 'danger', text: result.error });
    });
  }

  return (
    <SettingsCard title={BAND_SETTINGS_COPY.nameTitle} description={BAND_SETTINGS_COPY.nameBody}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <TextField
          label={BAND_SETTINGS_COPY.nameLabel}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={BAND_FORM_LIMITS.nameMaxLength}
          required
          disabled={!owner}
          hint={owner ? undefined : SETTINGS_COPY.readOnlyOwner}
        />
        {status && <Notice tone={status.tone}>{status.text}</Notice>}
        {owner && (
          <Button type="submit" className="self-start" disabled={pending || draft.trim() === bandName}>
            {pending ? FORM_COPY.saving : FORM_COPY.save}
          </Button>
        )}
      </form>
    </SettingsCard>
  );
}

function InvitesCard({ bandId, invites, emailOn }: { bandId: string; invites: InviteRow[]; emailOn: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<string>('member');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ link: string; emailed: boolean; email: string } | null>(null);
  const [copied, setCopied] = useState(false);

  function create(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setCreated(null);
    setCopied(false);
    startTransition(async () => {
      const result = await createInviteAction(bandId, { email, role });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCreated({ link: result.link, emailed: result.emailed, email: email.trim() });
      setEmail('');
      router.refresh();
    });
  }

  async function copy(link: string) {
    await navigator.clipboard.writeText(link).catch(() => null);
    setCopied(true);
  }

  return (
    <SettingsCard title={BAND_SETTINGS_COPY.invitesTitle} description={BAND_SETTINGS_COPY.invitesBody}>
      <form onSubmit={create} className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <TextField
          label={BAND_SETTINGS_COPY.inviteEmailLabel}
          labelAside={FORM_COPY.optional}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={BAND_SETTINGS_COPY.inviteEmailPlaceholder}
          autoComplete="off"
        />
        <SelectField label={BAND_SETTINGS_COPY.inviteRoleLabel} options={ROLE_OPTIONS} value={role} onChange={(e) => setRole(e.target.value)} />
        <Button type="submit" disabled={pending}>
          {pending ? BAND_SETTINGS_COPY.inviting : BAND_SETTINGS_COPY.inviteButton}
        </Button>
      </form>
      <p className="-mt-2 text-sm text-fg-subtle">{BAND_SETTINGS_COPY.inviteEmailHint}</p>
      {error && <Notice tone="danger">{error}</Notice>}
      {created && (
        <div className="flex flex-col gap-3 rounded-control border border-purple/45 bg-purple-soft p-4" role="status">
          <p className="text-sm font-medium">{BAND_SETTINGS_COPY.inviteCreated}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-control bg-surface-raised px-3 py-2 text-sm">{created.link}</code>
            <Button size="sm" variant="secondary" onClick={() => copy(created.link)}>
              {copied ? <Check size={ICON_SIZE.button} aria-hidden /> : <Copy size={ICON_SIZE.button} aria-hidden />}
              {copied ? BAND_SETTINGS_COPY.copied : BAND_SETTINGS_COPY.copyLink}
            </Button>
          </div>
          {created.email && (
            <p className="text-sm text-fg-muted">
              {created.emailed ? BAND_SETTINGS_COPY.inviteEmailed(created.email) : BAND_SETTINGS_COPY.inviteNotEmailed}
            </p>
          )}
          {!created.email && !emailOn && <p className="text-sm text-fg-muted">{BAND_SETTINGS_COPY.inviteNotEmailed}</p>}
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-semibold">{BAND_SETTINGS_COPY.pendingTitle}</h3>
        {invites.length === 0 ? (
          <p className="text-sm text-fg-muted">{BAND_SETTINGS_COPY.pendingEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{BAND_SETTINGS_COPY.pendingTo(invite.email)}</p>
                  <p className="text-xs text-fg-subtle">{BAND_SETTINGS_COPY.pendingExpires(formatDay(new Date(invite.expiresAt)))}</p>
                </div>
                <ToneChip tone="muted" label={SHELL_COPY.roleLabels[invite.role]} />
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      await revokeInviteAction(bandId, invite.id);
                      router.refresh();
                    })
                  }
                >
                  {BAND_SETTINGS_COPY.revoke}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SettingsCard>
  );
}

function DeleteBandCard({ bandId, bandName }: { bandId: string; bandName: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState('');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await deleteBandAction(bandId, confirm);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <SettingsCard title={BAND_SETTINGS_COPY.deleteTitle} description={BAND_SETTINGS_COPY.deleteBody} danger>
      <TextField
        label={BAND_SETTINGS_COPY.deleteConfirmLabel(bandName)}
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        autoComplete="off"
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="danger" className="self-start" onClick={remove} disabled={pending || confirm.trim() !== bandName.trim()}>
        {pending ? BAND_SETTINGS_COPY.deleting : BAND_SETTINGS_COPY.deleteButton}
      </Button>
    </SettingsCard>
  );
}
