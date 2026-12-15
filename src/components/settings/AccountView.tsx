'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ACCOUNT_COPY, FORM_COPY, SHELL_COPY } from '@config/copy';
import { ACCOUNT_LIMITS, DELETE_ACCOUNT_CONFIRM_WORD } from '@config/settings';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ToneChip } from '@/components/ui/ToneChip';
import { signOutAction } from '@/server/auth/actions';
import { deleteAccountAction, setTourSeenAction, updateNameAction } from '@/server/settings/actions';
import type { AccountData } from '@/server/settings/queries';
import { SettingsCard } from './SettingsCard';

type Status = { tone: 'success' | 'danger'; text: string } | null;

/** Settings → Account: name, sign-in methods, bands, tour, sign out, delete account. */
export function AccountView({ name, email, account }: { name: string; email: string | null; account: AccountData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [draft, setDraft] = useState(name);
  const [status, setStatus] = useState<Status>(null);
  const [confirm, setConfirm] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function saveName(event: React.FormEvent) {
    event.preventDefault();
    setStatus(null);
    startTransition(async () => {
      const result = await updateNameAction(draft);
      setStatus(result.ok ? { tone: 'success', text: FORM_COPY.saved } : { tone: 'danger', text: result.error });
    });
  }

  function showTour() {
    startTransition(async () => {
      await setTourSeenAction(false);
      router.refresh();
    });
  }

  function deleteAccount() {
    setDeleteError(null);
    startDelete(async () => {
      const result = await deleteAccountAction(confirm);
      if (!result.ok) setDeleteError(result.error);
    });
  }

  const providers = account.providers.map((p) => ACCOUNT_COPY.providers[p] ?? p);
  const blocked = account.blockers.length > 0;

  return (
    <>
      <SettingsCard title={ACCOUNT_COPY.profileTitle} description={ACCOUNT_COPY.profileBody}>
        <form onSubmit={saveName} className="flex flex-col gap-4">
          <TextField
            label={ACCOUNT_COPY.nameLabel}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={ACCOUNT_LIMITS.nameMaxLength}
            autoComplete="name"
            required
          />
          <TextField label={ACCOUNT_COPY.emailLabel} value={email ?? ''} hint={ACCOUNT_COPY.emailHint} readOnly disabled />
          {status && <Notice tone={status.tone}>{status.text}</Notice>}
          <Button type="submit" className="self-start" disabled={pending || draft.trim() === name}>
            {pending ? FORM_COPY.saving : FORM_COPY.save}
          </Button>
        </form>
      </SettingsCard>

      <SettingsCard title={ACCOUNT_COPY.signInTitle}>
        <ul className="flex flex-wrap gap-2">
          {(providers.length ? providers : [ACCOUNT_COPY.noProviders]).map((p) => (
            <li key={p}>
              <ToneChip tone="accent" label={p} />
            </li>
          ))}
        </ul>
      </SettingsCard>

      <SettingsCard title={ACCOUNT_COPY.bandsTitle}>
        <ul className="flex flex-col divide-y divide-line">
          {account.bands.map((b) => (
            <li key={b.bandId} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="truncate font-medium">{b.bandName}</span>
              <ToneChip tone="muted" label={SHELL_COPY.roleLabels[b.role]} />
            </li>
          ))}
        </ul>
      </SettingsCard>

      <SettingsCard title={ACCOUNT_COPY.tourTitle} description={ACCOUNT_COPY.tourBody}>
        <Button variant="secondary" className="self-start" onClick={showTour} disabled={pending}>
          {ACCOUNT_COPY.tourButton}
        </Button>
      </SettingsCard>

      <SettingsCard title={ACCOUNT_COPY.signOutTitle} description={ACCOUNT_COPY.signOutBody}>
        <Button variant="secondary" className="self-start" onClick={() => startTransition(() => signOutAction())}>
          {ACCOUNT_COPY.signOut}
        </Button>
      </SettingsCard>

      <SettingsCard title={ACCOUNT_COPY.deleteTitle} description={ACCOUNT_COPY.deleteBody} danger>
        {blocked ? (
          <Notice tone="danger">{ACCOUNT_COPY.deleteBlocked(account.blockers.map((b) => b.bandName).join(', '))}</Notice>
        ) : (
          <>
            {account.deleteBands.length > 0 && (
              <Notice tone="info">{ACCOUNT_COPY.deleteBands(account.deleteBands.map((b) => b.bandName).join(', '))}</Notice>
            )}
            <TextField
              label={ACCOUNT_COPY.deleteConfirmLabel(DELETE_ACCOUNT_CONFIRM_WORD)}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
            />
            {deleteError && <Notice tone="danger">{deleteError}</Notice>}
            <Button
              variant="danger"
              className="self-start"
              onClick={deleteAccount}
              disabled={deleting || confirm.trim() !== DELETE_ACCOUNT_CONFIRM_WORD}
            >
              {deleting ? ACCOUNT_COPY.deleting : ACCOUNT_COPY.deleteButton}
            </Button>
          </>
        )}
      </SettingsCard>
    </>
  );
}
