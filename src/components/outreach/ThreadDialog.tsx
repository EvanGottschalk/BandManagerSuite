'use client';

import { MessageSquareReply, PenLine } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { CONTACT_TYPES } from '@config/contacts';
import { FORM_COPY, LOG_REPLY_COPY, THREAD_COPY } from '@config/copy';
import { DIRECT_CONTACTS_ROUTE, OUTREACH_LIMITS, OUTREACH_STAGES, THREAD_UI } from '@config/outreach';
import { ICON_SIZE } from '@config/ui_config';
import type { OutreachStage } from '@/generated/prisma/enums';
import { Button } from '@/components/ui/Button';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { todayString } from '@/lib/gigs/gigs';
import {
  loadThreadAction,
  logReplyAction,
  removeFromCampaignAction,
  setFollowUpAction,
  setStageAction,
  setThreadNotesAction,
} from '@/server/outreach/actions';
import type { DraftView, MessageView, ThreadDetail } from '@/server/outreach/queries';
import { DraftEditor, sendErrorText } from './DraftEditor';

/** One contact's conversation in a campaign. Loads its messages when opened. */
export function ThreadDialog({
  bandId,
  threadId,
  readOnly,
  emailOn,
  onClose,
}: {
  bandId: string;
  threadId: string | null;
  readOnly: boolean;
  emailOn: boolean;
  onClose: () => void;
}) {
  if (!threadId) return null;
  // Keyed by thread, so opening another conversation starts from a clean state.
  return <ThreadModal key={threadId} bandId={bandId} threadId={threadId} readOnly={readOnly} emailOn={emailOn} onClose={onClose} />;
}

function ThreadModal({
  bandId,
  threadId,
  readOnly,
  emailOn,
  onClose,
}: {
  bandId: string;
  threadId: string;
  readOnly: boolean;
  emailOn: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0); // Remounts the editor after a reload
  const [, startTransition] = useTransition();

  const load = useCallback(() => {
    startTransition(async () => {
      const next = await loadThreadAction(bandId, threadId);
      setFailed(!next);
      setThread(next);
      setVersion((v) => v + 1);
    });
  }, [bandId, threadId]);

  useEffect(() => load(), [load]);

  const changed = useCallback(() => {
    load();
    router.refresh();
  }, [load, router]);

  return (
    <Modal
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={thread ? THREAD_COPY.title(thread.contact.name) : THREAD_COPY.loading}
      description={thread ? THREAD_COPY.description(thread.campaignName) : undefined}
    >
      {failed ? (
        <Notice tone="danger">{THREAD_COPY.loadFailed}</Notice>
      ) : !thread ? (
        <ThreeDotLoader label={THREAD_COPY.loading} className="py-8" />
      ) : (
        <ThreadBody
          key={version}
          bandId={bandId}
          thread={thread}
          readOnly={readOnly}
          emailOn={emailOn}
          onChanged={changed}
          onRemoved={() => {
            onClose();
            router.refresh();
          }}
        />
      )}
    </Modal>
  );
}

function ThreadBody({
  bandId,
  thread,
  readOnly,
  emailOn,
  onChanged,
  onRemoved,
}: {
  bandId: string;
  thread: ThreadDetail;
  readOnly: boolean;
  emailOn: boolean;
  onChanged: () => void;
  onRemoved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState(thread.notes ?? '');
  const [composing, setComposing] = useState<'pitch' | 'follow_up' | null>(null);
  const [replying, setReplying] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, startTransition] = useTransition();

  const pendingMessage = thread.messages.find((m) => m.status === 'draft' || m.status === 'scheduled' || m.status === 'failed');
  const history = thread.messages.filter((m) => m !== pendingMessage);
  const sentAny = thread.messages.some((m) => m.status === 'sent' && m.kind !== 'reply');
  const lastSubject = [...thread.messages].reverse().find((m) => m.status === 'sent')?.subject ?? '';
  const draft: DraftView | null = pendingMessage
    ? {
        id: pendingMessage.id,
        kind: pendingMessage.kind,
        status: pendingMessage.status,
        subject: pendingMessage.subject,
        body: pendingMessage.body,
        aiDrafted: pendingMessage.aiDrafted,
        scheduledFor: pendingMessage.scheduledFor,
        error: pendingMessage.error,
      }
    : null;
  const contactType = CONTACT_TYPES.find((t) => t.id === thread.contact.type)?.label ?? thread.contact.type;

  function act(task: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) setError(result.error ?? null);
      else onChanged();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-fg-muted">
        <span>{[contactType, thread.contact.organization, thread.contact.email].filter(Boolean).join(' · ')}</span>
        <Link href={`${DIRECT_CONTACTS_ROUTE}/${thread.contact.id}`} className="text-fg hover:underline">
          {THREAD_COPY.contactPage}
        </Link>
      </div>
      {thread.contact.optedOut && <Notice tone="info">{THREAD_COPY.optedOut}</Notice>}
      {!thread.contact.email && !thread.contact.optedOut && <Notice tone="info">{THREAD_COPY.noEmail}</Notice>}

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={THREAD_COPY.stageLabel}
          options={OUTREACH_STAGES.map((s) => ({ value: s.id, label: s.label }))}
          value={thread.stage}
          onChange={(e) => act(() => setStageAction(bandId, thread.id, e.target.value as OutreachStage))}
          disabled={readOnly || pending}
          hint={OUTREACH_STAGES.find((s) => s.id === thread.stage)?.hint}
        />
        <div className="flex items-end gap-2">
          <TextField
            type="date"
            label={THREAD_COPY.followUpLabel}
            value={thread.followUpOn ?? ''}
            onChange={(e) => act(() => setFollowUpAction(bandId, thread.id, e.target.value))}
            disabled={readOnly || pending}
            hint={THREAD_COPY.followUpHint}
            className="flex-1"
          />
        </div>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">{THREAD_COPY.historyHeading}</h3>
        {history.length === 0 ? (
          <p className="text-sm text-fg-muted">{THREAD_COPY.noMessages}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {history.map((m) => (
              <li key={m.id}>
                <MessageItem message={m} />
              </li>
            ))}
          </ol>
        )}
      </section>

      {draft ? (
        <section className="flex flex-col gap-3 rounded-card border border-purple/40 p-4">
          <h3 className="text-sm font-semibold">{THREAD_COPY.draftHeading[draft.kind === 'follow_up' ? 'follow_up' : 'pitch']}</h3>
          <DraftEditor
            bandId={bandId}
            threadId={thread.id}
            contact={thread.contact}
            draft={draft}
            defaultKind={sentAny ? 'follow_up' : 'pitch'}
            emailOn={emailOn}
            readOnly={readOnly}
            onChanged={onChanged}
          />
        </section>
      ) : composing ? (
        <section className="flex flex-col gap-3 rounded-card border border-purple/40 p-4">
          <h3 className="text-sm font-semibold">{THREAD_COPY.draftHeading[composing]}</h3>
          <DraftEditor
            bandId={bandId}
            threadId={thread.id}
            contact={thread.contact}
            draft={null}
            defaultKind={composing}
            emailOn={emailOn}
            readOnly={readOnly}
            onChanged={onChanged}
          />
        </section>
      ) : (
        !readOnly &&
        !thread.contact.optedOut && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setComposing(sentAny ? 'follow_up' : 'pitch')}>
              <PenLine size={ICON_SIZE.button} />
              {sentAny ? THREAD_COPY.newFollowUp : THREAD_COPY.newPitch}
            </Button>
          </div>
        )
      )}

      {!readOnly && (
        <section className="flex flex-col gap-3 border-t border-line pt-5">
          {replying ? (
            <LogReplyForm
              bandId={bandId}
              threadId={thread.id}
              lastSubject={lastSubject}
              onDone={() => {
                setReplying(false);
                onChanged();
              }}
              onCancel={() => setReplying(false)}
            />
          ) : (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setReplying(true)}>
              <MessageSquareReply size={ICON_SIZE.button} />
              {THREAD_COPY.logReply}
            </Button>
          )}
          <TextArea
            label={THREAD_COPY.notesLabel}
            rows={THREAD_UI.notesRows}
            maxLength={OUTREACH_LIMITS.threadNotesMaxLength}
            placeholder={THREAD_COPY.notesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => act(() => setThreadNotesAction(bandId, thread.id, notes))}
              disabled={pending || notes === (thread.notes ?? '')}
            >
              {THREAD_COPY.saveNotes}
            </Button>
            {confirmRemove ? (
              <Button
                variant="danger"
                size="sm"
                autoFocus
                onBlur={() => setConfirmRemove(false)}
                onClick={() =>
                  startTransition(async () => {
                    const result = await removeFromCampaignAction(bandId, thread.id);
                    if (result.ok) onRemoved();
                    else setError(result.error);
                  })
                }
              >
                {THREAD_COPY.confirmRemove}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)}>
                {THREAD_COPY.removeFromCampaign}
              </Button>
            )}
          </div>
        </section>
      )}
      {readOnly && thread.notes && <p className="text-sm whitespace-pre-line text-fg-muted">{thread.notes}</p>}
    </div>
  );
}

function MessageItem({ message: m }: { message: MessageView }) {
  const [open, setOpen] = useState(false);
  const inbound = m.kind === 'reply';
  const long = m.body.length > THREAD_UI.collapseAfterChars;
  return (
    <article className={cn('rounded-control border p-3', inbound ? 'border-purple/40 bg-purple-soft' : 'border-line')}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-xs font-semibold">{THREAD_COPY.kinds[m.kind]}</p>
        <p className="text-xs text-fg-subtle">
          {m.status === 'canceled' ? (
            THREAD_COPY.canceledLine
          ) : m.sentAt ? (
            <LocalDateTime
              iso={m.sentAt}
              format={(when) => (inbound ? THREAD_COPY.repliedLine(when) : THREAD_COPY.sentLine(when, m.sentVia ?? 'manual'))}
            />
          ) : (
            sendErrorText(m.error)
          )}
        </p>
      </header>
      <p className="mt-1 text-sm font-medium">{m.subject}</p>
      <p className={cn('mt-1 text-sm whitespace-pre-line text-fg-muted', !open && long && 'line-clamp-4')}>{m.body}</p>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 cursor-pointer text-xs text-fg hover:underline">
          {open ? THREAD_COPY.showLess : THREAD_COPY.showMore}
        </button>
      )}
    </article>
  );
}

function LogReplyForm({
  bandId,
  threadId,
  lastSubject,
  onDone,
  onCancel,
}: {
  bandId: string;
  threadId: string;
  lastSubject: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState(todayString());
  const [subject, setSubject] = useState(LOG_REPLY_COPY.subjectDefault(lastSubject));
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-4 rounded-card border border-line p-4">
      <div>
        <h3 className="text-sm font-semibold">{LOG_REPLY_COPY.title}</h3>
        <p className="text-xs text-fg-muted">{LOG_REPLY_COPY.description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <TextField type="date" label={LOG_REPLY_COPY.dateLabel} value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField
          label={LOG_REPLY_COPY.subjectLabel}
          value={subject}
          maxLength={OUTREACH_LIMITS.subjectMaxLength}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>
      <TextArea
        label={LOG_REPLY_COPY.bodyLabel}
        rows={THREAD_UI.replyRows}
        maxLength={OUTREACH_LIMITS.bodyMaxLength}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          {FORM_COPY.cancel}
        </Button>
        <Button
          disabled={pending || !subject.trim() || !body.trim()}
          onClick={() =>
            startTransition(async () => {
              const result = await logReplyAction(bandId, threadId, { subject, body, date });
              if (result.ok) onDone();
              else setError(result.error);
            })
          }
        >
          {pending ? <ThreeDotLoader className="text-on-purple" label={FORM_COPY.saving} /> : LOG_REPLY_COPY.save}
        </Button>
      </div>
    </div>
  );
}
