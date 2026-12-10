'use client';

import { NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { MANAGER_NOTE_KINDS, MANAGER_NOTE_LIMITS } from '@config/ai';
import { FORM_COPY, NOTES_COPY } from '@config/copy';
import { CHAT_UI, ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { TextArea } from '@/components/ui/TextArea';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { fieldControlClasses, fieldLabelClasses } from '@/components/ui/fieldStyles';
import { deleteNoteAction, saveNoteAction } from '@/server/notes/actions';
import type { ManagerNoteView, NoteFormState } from '@/server/notes/schema';

/** The Band Manager's memory: notes it keeps in context. Members can add, edit, and remove them. */
export function NotesPanel({
  bandId,
  notes,
  canWrite,
}: {
  bandId: string;
  notes: ManagerNoteView[];
  canWrite: boolean;
}) {
  const [editing, setEditing] = useState<ManagerNoteView | 'new' | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const atLimit = notes.length >= MANAGER_NOTE_LIMITS.maxNotes;

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteNoteAction(bandId, id);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold italic">
            <NotebookPen size={ICON_SIZE.button} className="text-purple" />
            {NOTES_COPY.heading}
          </h2>
          <p className="mt-1 text-xs text-fg-muted">{NOTES_COPY.description}</p>
        </div>
        {canWrite && (
          <Button
            variant="ghost"
            size="sm"
            className="size-8 shrink-0 px-0"
            aria-label={NOTES_COPY.add}
            onClick={() => setEditing('new')}
            disabled={atLimit}
          >
            <Plus size={ICON_SIZE.button} />
          </Button>
        )}
      </div>

      {error && <Notice tone="danger">{error}</Notice>}
      {atLimit && canWrite && <p className="text-xs text-fg-subtle">{NOTES_COPY.limitReached}</p>}

      {notes.length === 0 ? (
        <p className="text-sm text-fg-muted">{NOTES_COPY.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-busy={pending || undefined}>
          {notes.map((note) => (
            <li key={note.id} className="group rounded-card border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs font-medium">
                  {NOTES_COPY.kinds[note.kind]}
                </span>
                {canWrite && (
                  <div className="flex gap-0.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="size-7 px-0"
                      aria-label={NOTES_COPY.edit}
                      onClick={() => setEditing(note)}
                      disabled={pending}
                    >
                      <Pencil size={ICON_SIZE.chip} />
                    </Button>
                    {confirmingId === note.id ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => remove(note.id)}
                        onBlur={() => setConfirmingId(null)}
                        disabled={pending}
                        autoFocus
                      >
                        {NOTES_COPY.confirmRemove}
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="size-7 px-0"
                        aria-label={NOTES_COPY.remove}
                        onClick={() => setConfirmingId(note.id)}
                        disabled={pending}
                      >
                        <Trash2 size={ICON_SIZE.chip} />
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <p className="mt-2 text-sm">{note.text}</p>
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <Modal
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          title={editing === 'new' ? NOTES_COPY.dialogAddTitle : NOTES_COPY.dialogEditTitle}
        >
          {editing !== null && (
            <NoteForm
              key={editing === 'new' ? 'new' : editing.id}
              bandId={bandId}
              note={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function NoteForm({ bandId, note, onDone }: { bandId: string; note: ManagerNoteView | null; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(saveNoteAction, {} as NoteFormState);
  const values = state.values ?? { kind: note?.kind ?? MANAGER_NOTE_KINDS[0], text: note?.text ?? '' };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.savedAt) onDone();
  }, [state.savedAt, onDone]);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="bandId" value={bandId} />
      {note && <input type="hidden" name="noteId" value={note.id} />}
      <label className="flex flex-col gap-1.5">
        <span className={fieldLabelClasses}>{NOTES_COPY.kindLabel}</span>
        <select name="kind" defaultValue={values.kind} className={fieldControlClasses(Boolean(errors.kind), 'h-11')}>
          {MANAGER_NOTE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {NOTES_COPY.kinds[kind]}
            </option>
          ))}
        </select>
      </label>
      <TextArea
        name="text"
        required
        autoFocus
        rows={CHAT_UI.noteTextareaRows}
        maxLength={MANAGER_NOTE_LIMITS.textMaxLength}
        label={NOTES_COPY.textLabel}
        placeholder={NOTES_COPY.textPlaceholder}
        defaultValue={values.text}
        error={errors.text}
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
