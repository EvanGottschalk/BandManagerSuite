'use client';

import { CalendarClock, Mail, Send, Sparkles, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { DRAFT_COPY, SEND_ERROR_COPY } from '@config/copy';
import { OUTREACH_LIMITS, OUTREACH_PITCH } from '@config/outreach';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Notice } from '@/components/ui/Notice';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { buildMailto } from '@/lib/outreach/outreach';
import {
  cancelScheduleAction,
  deleteMessageAction,
  draftWithAiAction,
  markSentAction,
  saveDraftAction,
  scheduleMessageAction,
  sendMessageAction,
} from '@/server/outreach/actions';
import type { DraftView } from '@/server/outreach/queries';

export type DraftContact = { name: string; email: string | null; optedOut: boolean };
type Kind = 'pitch' | 'follow_up';

/** A send problem stored on a failed message, as text for the user. */
export function sendErrorText(code: string | null): string | null {
  if (!code) return null;
  return code in SEND_ERROR_COPY ? SEND_ERROR_COPY[code as keyof typeof SEND_ERROR_COPY] : code;
}

/** "YYYY-MM-DDTHH:MM" in the browser's time zone, a little from now (the schedule picker's start). */
function inAnHour(): string {
  const d = new Date(Date.now() + OUTREACH_LIMITS.scheduleDefaultMinutes * 60 * 1000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/**
 * Writing, reviewing, and sending one email: edit it, write it with AI, save it, send it from
 * the app, schedule it, or open it in an email app and mark it as sent. `onChanged` runs after
 * anything is saved or sent (the parent reloads).
 */
export function DraftEditor({
  bandId,
  threadId,
  contact,
  draft,
  defaultKind,
  emailOn,
  readOnly,
  onChanged,
}: {
  bandId: string;
  threadId: string;
  contact: DraftContact;
  draft: DraftView | null;
  defaultKind: Kind;
  emailOn: boolean;
  readOnly: boolean;
  onChanged: () => void;
}) {
  const [messageId, setMessageId] = useState(draft?.id ?? null);
  // A draft keeps its kind; a new one is a pitch or a follow-up depending on where it was started.
  const kind: Kind = draft && draft.kind !== 'reply' ? draft.kind : defaultKind;
  const [subject, setSubject] = useState(draft?.subject ?? '');
  const [body, setBody] = useState(draft?.body ?? '');
  const [notes, setNotes] = useState('');
  const [dirty, setDirty] = useState(false);
  const [ai, setAi] = useState(draft?.aiDrafted ?? false);
  const [scheduling, setScheduling] = useState(false);
  const [scheduleAt, setScheduleAt] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'ai' | 'save' | 'send' | 'other' | null>(null);
  const [, startTransition] = useTransition();

  const scheduled = draft?.status === 'scheduled';
  const failed = draft?.status === 'failed' ? sendErrorText(draft.error) : null;
  const blocked = contact.optedOut;
  const canSend = emailOn && Boolean(contact.email) && !blocked;
  const hasText = subject.trim() !== '' && body.trim() !== '';
  const locked = readOnly || scheduled || blocked || busy !== null;

  function run(which: NonNullable<typeof busy>, task: () => Promise<string | null | void>) {
    setError(null);
    setNotice(null);
    setBusy(which);
    startTransition(async () => {
      try {
        const problem = await task();
        if (problem) setError(problem);
      } finally {
        setBusy(null);
      }
    });
  }

  /** Saves edits first when needed; returns the message id (or null after showing an error). */
  async function ensureSaved(): Promise<string | null> {
    if (messageId && !dirty) return messageId;
    const result = await saveDraftAction(bandId, threadId, { kind, subject, body, messageId });
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    setMessageId(result.id);
    setDirty(false);
    setAi(false);
    return result.id;
  }

  const edit = (apply: () => void) => {
    apply();
    setDirty(true);
    setConfirmDiscard(false);
  };

  const writeWithAi = () =>
    run('ai', async () => {
      const result = await draftWithAiAction(bandId, threadId, { kind, notes });
      if (!result.ok) return result.error;
      setMessageId(result.id);
      setSubject(result.subject);
      setBody(result.body);
      setDirty(false);
      setAi(true);
      onChanged();
    });

  const save = () =>
    run('save', async () => {
      if (await ensureSaved()) {
        setNotice(DRAFT_COPY.saved);
        onChanged();
      }
    });

  const send = () =>
    run('send', async () => {
      const id = await ensureSaved();
      if (!id) return;
      const result = await sendMessageAction(bandId, id);
      onChanged();
      return result.ok ? undefined : result.error;
    });

  const schedule = () =>
    run('other', async () => {
      const when = new Date(scheduleAt);
      if (Number.isNaN(when.getTime())) return SEND_ERROR_COPY.past;
      const id = await ensureSaved();
      if (!id) return;
      const result = await scheduleMessageAction(bandId, id, when.toISOString());
      if (result.ok) setScheduling(false);
      onChanged();
      return result.ok ? undefined : result.error;
    });

  const unschedule = () =>
    run('other', async () => {
      if (!messageId) return;
      const result = await cancelScheduleAction(bandId, messageId);
      onChanged();
      return result.ok ? undefined : result.error;
    });

  const markSent = () =>
    run('other', async () => {
      const id = await ensureSaved();
      if (!id) return;
      const result = await markSentAction(bandId, id);
      onChanged();
      return result.ok ? undefined : result.error;
    });

  const discard = () =>
    run('other', async () => {
      if (!messageId) return;
      const result = await deleteMessageAction(bandId, messageId);
      onChanged();
      return result.ok ? undefined : result.error;
    });

  return (
    <div className="flex flex-col gap-4">
      {failed && <Notice tone="danger">{DRAFT_COPY.failed(failed)}</Notice>}
      {scheduled && draft?.scheduledFor && (
        <Notice tone="info" className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <LocalDateTime iso={draft.scheduledFor} format={DRAFT_COPY.scheduledFor} />
          </span>
          {!readOnly && (
            <Button size="sm" variant="secondary" onClick={unschedule} disabled={busy !== null}>
              {DRAFT_COPY.cancelSchedule}
            </Button>
          )}
        </Notice>
      )}

      {!readOnly && !scheduled && !blocked && (
        <div className="flex flex-col gap-3 rounded-control border border-line p-3">
          <TextField
            label={DRAFT_COPY.notesLabel}
            placeholder={DRAFT_COPY.notesPlaceholder}
            maxLength={OUTREACH_PITCH.notesMaxLength}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button variant={hasText ? 'secondary' : 'primary'} size="sm" className="self-start" onClick={writeWithAi} disabled={busy !== null}>
            {busy === 'ai' ? (
              <ThreeDotLoader className={hasText ? undefined : 'text-on-purple'} label={DRAFT_COPY.aiWriting} />
            ) : (
              <>
                <Sparkles size={ICON_SIZE.button} />
                {hasText ? DRAFT_COPY.aiRewrite : DRAFT_COPY.aiWrite}
              </>
            )}
          </Button>
        </div>
      )}

      {ai && !dirty && hasText && <p className="text-xs text-fg-subtle">{DRAFT_COPY.aiBadge}</p>}
      <TextField
        label={DRAFT_COPY.subjectLabel}
        value={subject}
        maxLength={OUTREACH_LIMITS.subjectMaxLength}
        onChange={(e) => edit(() => setSubject(e.target.value))}
        disabled={locked}
      />
      <TextArea
        label={DRAFT_COPY.bodyLabel}
        rows={OUTREACH_PITCH.bodyRows}
        value={body}
        maxLength={OUTREACH_LIMITS.bodyMaxLength}
        onChange={(e) => edit(() => setBody(e.target.value))}
        disabled={locked}
      />

      {error && <Notice tone="danger">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      {!readOnly && !scheduled && !blocked && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {canSend && (
              <Button onClick={send} disabled={!hasText || busy !== null} title={contact.email ? DRAFT_COPY.sendTo(contact.email) : undefined}>
                {busy === 'send' ? (
                  <ThreeDotLoader className="text-on-purple" label={DRAFT_COPY.sending} />
                ) : (
                  <>
                    <Send size={ICON_SIZE.button} />
                    {DRAFT_COPY.send}
                  </>
                )}
              </Button>
            )}
            {canSend && (
              <Button variant="secondary" onClick={() => {
                setScheduleAt((v) => v || inAnHour());
                setScheduling((s) => !s);
              }} disabled={!hasText || busy !== null} aria-expanded={scheduling}>
                <CalendarClock size={ICON_SIZE.button} />
                {DRAFT_COPY.schedule}
              </Button>
            )}
            <Button variant={canSend ? 'ghost' : 'secondary'} onClick={save} disabled={!hasText || !dirty || busy !== null}>
              {busy === 'save' ? <ThreeDotLoader label={DRAFT_COPY.save} /> : DRAFT_COPY.save}
            </Button>
            {messageId &&
              (confirmDiscard ? (
                <Button variant="danger" size="sm" onClick={discard} onBlur={() => setConfirmDiscard(false)} autoFocus disabled={busy !== null}>
                  {DRAFT_COPY.confirmDiscard}
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setConfirmDiscard(true)} aria-label={DRAFT_COPY.discard}>
                  <Trash2 size={ICON_SIZE.button} />
                </Button>
              ))}
          </div>

          {scheduling && (
            <div className="flex flex-wrap items-end gap-2">
              <TextField
                type="datetime-local"
                label={DRAFT_COPY.scheduleLabel}
                value={scheduleAt}
                onChange={(e) => setScheduleAt(e.target.value)}
                className="w-60"
              />
              <Button variant="secondary" onClick={schedule} disabled={!scheduleAt || busy !== null} className="mb-1.5">
                {DRAFT_COPY.scheduleConfirm}
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <p className="text-xs text-fg-subtle">{DRAFT_COPY.markSentHint}</p>
            <div className="flex flex-wrap gap-2">
              {contact.email && hasText && (
                <a href={buildMailto(contact.email, subject, body)} className={buttonClasses('ghost', 'sm')}>
                  <Mail size={ICON_SIZE.button} />
                  {DRAFT_COPY.openEmail}
                </a>
              )}
              <Button variant="ghost" size="sm" onClick={markSent} disabled={!hasText || busy !== null}>
                {DRAFT_COPY.markSent}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
