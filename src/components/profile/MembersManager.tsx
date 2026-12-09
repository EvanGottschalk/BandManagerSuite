'use client';

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { MEMBER_FORM_LIMITS, PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import { FORM_COPY, MEMBERS_COPY } from '@config/copy';
import { ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { deleteMemberAction, moveMemberAction, saveMemberAction } from '@/server/members/actions';
import type { MemberFormState } from '@/server/members/schema';

export type LineupMember = { id: string; name: string; role: string | null; bio: string | null };

/** Lineup list with add / edit / remove / reorder. Viewers see the list only. */
export function MembersManager({
  bandId,
  members,
  readOnly,
}: {
  bandId: string;
  members: LineupMember[];
  readOnly: boolean;
}) {
  // null = closed, 'new' = adding, otherwise the member being edited.
  const [editing, setEditing] = useState<LineupMember | 'new' | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const atLimit = members.length >= MEMBER_FORM_LIMITS.maxMembers;

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
    });
  }

  const addButton = !readOnly && (
    <Button onClick={() => setEditing('new')} disabled={atLimit}>
      <Plus size={ICON_SIZE.button} />
      {MEMBERS_COPY.add}
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      {readOnly && <Notice tone="info">{FORM_COPY.readOnly}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}

      {members.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title={MEMBERS_COPY.emptyTitle} actions={addButton}>
            <p>{MEMBERS_COPY.emptyBody}</p>
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-fg-muted">{MEMBERS_COPY.description}</p>
            {addButton}
          </div>
          {atLimit && !readOnly && <p className="text-xs text-fg-subtle">{MEMBERS_COPY.limitReached}</p>}
          <ol className="flex flex-col gap-3" aria-busy={pending || undefined}>
            {members.map((member, index) => (
              <li key={member.id}>
                <Card className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{member.name}</p>
                    {member.role && <p className="text-sm text-purple">{member.role}</p>}
                    {member.bio && <p className="mt-2 text-sm whitespace-pre-line text-fg-muted">{member.bio}</p>}
                  </div>
                  {!readOnly && (
                    <MemberRowActions
                      disabled={pending}
                      isFirst={index === 0}
                      isLast={index === members.length - 1}
                      onEdit={() => setEditing(member)}
                      onMove={(direction) => run(() => moveMemberAction(bandId, member.id, direction))}
                      onRemove={() => run(() => deleteMemberAction(bandId, member.id))}
                    />
                  )}
                </Card>
              </li>
            ))}
          </ol>
        </>
      )}

      {!readOnly && (
        <Modal
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          title={editing === 'new' ? MEMBERS_COPY.dialogAddTitle : MEMBERS_COPY.dialogEditTitle}
        >
          {editing !== null && (
            <MemberForm
              // Remount per member so the form starts from that member's values.
              key={editing === 'new' ? 'new' : editing.id}
              bandId={bandId}
              member={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function MemberRowActions({
  disabled,
  isFirst,
  isLast,
  onEdit,
  onMove,
  onRemove,
}: {
  disabled: boolean;
  isFirst: boolean;
  isLast: boolean;
  onEdit: () => void;
  onMove: (direction: 'up' | 'down') => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const iconButton = 'size-8 px-0';

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button variant="ghost" size="sm" className={iconButton} aria-label={MEMBERS_COPY.moveUp} disabled={disabled || isFirst} onClick={() => onMove('up')}>
        <ArrowUp size={ICON_SIZE.button} />
      </Button>
      <Button variant="ghost" size="sm" className={iconButton} aria-label={MEMBERS_COPY.moveDown} disabled={disabled || isLast} onClick={() => onMove('down')}>
        <ArrowDown size={ICON_SIZE.button} />
      </Button>
      <Button variant="ghost" size="sm" onClick={onEdit} disabled={disabled}>
        <Pencil size={ICON_SIZE.button} />
        {MEMBERS_COPY.edit}
      </Button>
      {confirming ? (
        <Button variant="danger" size="sm" onClick={onRemove} onBlur={() => setConfirming(false)} disabled={disabled} autoFocus>
          {MEMBERS_COPY.confirmRemove}
        </Button>
      ) : (
        <Button variant="ghost" size="sm" className={iconButton} aria-label={MEMBERS_COPY.remove} onClick={() => setConfirming(true)} disabled={disabled}>
          <Trash2 size={ICON_SIZE.button} />
        </Button>
      )}
    </div>
  );
}

function MemberForm({
  bandId,
  member,
  onDone,
}: {
  bandId: string;
  member: LineupMember | null;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveMemberAction, {} as MemberFormState);
  const values = state.values ?? { name: member?.name ?? '', role: member?.role ?? '', bio: member?.bio ?? '' };
  const errors = state.fieldErrors ?? {};

  // Close the dialog once a save succeeds.
  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {member && <input type="hidden" name="memberId" value={member.id} />}
      <TextField
        name="name"
        required
        autoFocus
        maxLength={MEMBER_FORM_LIMITS.nameMaxLength}
        label={MEMBERS_COPY.nameLabel}
        defaultValue={values.name}
        error={errors.name}
      />
      <TextField
        name="role"
        maxLength={MEMBER_FORM_LIMITS.roleMaxLength}
        label={MEMBERS_COPY.roleLabel}
        labelAside={FORM_COPY.optional}
        placeholder={MEMBERS_COPY.rolePlaceholder}
        defaultValue={values.role}
        error={errors.role}
      />
      <TextArea
        name="bio"
        rows={PROFILE_TEXTAREA_ROWS.memberBio}
        maxLength={MEMBER_FORM_LIMITS.bioMaxLength}
        label={MEMBERS_COPY.bioLabel}
        labelAside={FORM_COPY.optional}
        placeholder={MEMBERS_COPY.bioPlaceholder}
        defaultValue={values.bio}
        error={errors.bio}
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
