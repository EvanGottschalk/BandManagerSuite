'use client';

import { Check, Copy, Mail, Send, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { MAILTO_PREFIX } from '@config/contacts';
import { PITCH_COPY } from '@config/copy';
import { BOOKING_PITCH } from '@config/gigs';
import { PROFILE_TEXTAREA_ROWS } from '@config/band_profile';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { draftBookingPitchAction } from '@/server/gigs/actions';
import { saveBookingPitchAction } from '@/server/outreach/actions';

export type PitchContact = { id: string; name: string; email: string | null };

/** "Draft a booking pitch": pick who it's to, add notes, and get an editable email from Claude. */
export function PitchDialog({
  bandId,
  open,
  onOpenChange,
  venue,
  gigId,
  contacts,
  defaultContactId,
  epkPublished,
}: {
  bandId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venue: { id: string; name: string };
  gigId: string | null;
  contacts: PitchContact[];
  defaultContactId: string | null;
  epkPublished: boolean;
}) {
  const [contactId, setContactId] = useState(defaultContactId ?? '');
  const [notes, setNotes] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'subject' | 'body' | null>(null);
  const [pending, startTransition] = useTransition();
  const [saving, startSaving] = useTransition();
  const router = useRouter();
  const email = contacts.find((c) => c.id === contactId)?.email ?? null;

  function generate() {
    setError(null);
    startTransition(async () => {
      const result = await draftBookingPitchAction(bandId, { venueId: venue.id, gigId, contactId: contactId || null, notes });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSubject(result.subject);
      setBody(result.body);
      setHasDraft(true);
    });
  }

  // Hands the edited pitch to Direct Promotion (as a draft in the gig's or venue's booking
  // campaign) and opens it there, where it can be sent and followed up.
  function saveToOutreach() {
    if (!contactId) return;
    setError(null);
    startSaving(async () => {
      const result = await saveBookingPitchAction(bandId, { venueId: venue.id, gigId, contactId, subject, body });
      if (!result.ok) return setError(result.error);
      onOpenChange(false);
      router.push(result.href);
    });
  }

  async function copy(which: 'subject' | 'body') {
    await navigator.clipboard.writeText(which === 'subject' ? subject : body);
    setCopied(which);
  }

  const mailto =
    email && hasDraft
      ? `${MAILTO_PREFIX}${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
      : null;

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={PITCH_COPY.title} description={PITCH_COPY.description(venue.name)}>
      <div className="flex flex-col gap-5">
        {!epkPublished && <Notice tone="info">{PITCH_COPY.epkMissing}</Notice>}
        {contacts.length > 0 && (
          <SelectField
            label={PITCH_COPY.contactLabel}
            options={[{ value: '', label: PITCH_COPY.noContact }, ...contacts.map((c) => ({ value: c.id, label: c.name }))]}
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
          />
        )}
        <TextArea
          label={PITCH_COPY.notesLabel}
          rows={PROFILE_TEXTAREA_ROWS.memberBio}
          maxLength={BOOKING_PITCH.notesMaxLength}
          placeholder={PITCH_COPY.notesPlaceholder}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <Button onClick={generate} disabled={pending} variant={hasDraft ? 'secondary' : 'primary'} className="self-start">
          {pending ? (
            <ThreeDotLoader className={hasDraft ? undefined : 'text-on-purple'} label={PITCH_COPY.generating} />
          ) : (
            <>
              <Sparkles size={ICON_SIZE.button} />
              {hasDraft ? PITCH_COPY.regenerate : PITCH_COPY.generate}
            </>
          )}
        </Button>
        {error && <Notice tone="danger">{error}</Notice>}

        {hasDraft && (
          <>
            <div className="flex items-end gap-2">
              <TextField
                label={PITCH_COPY.subjectLabel}
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setCopied(null);
                }}
                className="flex-1"
              />
              <CopyButton copied={copied === 'subject'} onClick={() => copy('subject')} />
            </div>
            <div className="flex flex-col gap-2">
              <TextArea
                label={PITCH_COPY.bodyLabel}
                rows={BOOKING_PITCH.bodyRows}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setCopied(null);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <CopyButton copied={copied === 'body'} onClick={() => copy('body')} withLabel />
                {mailto && (
                  <a href={mailto} className={buttonClasses('secondary', 'sm')}>
                    <Mail size={ICON_SIZE.button} />
                    {PITCH_COPY.openEmail}
                  </a>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <p className="text-xs text-fg-subtle">{contactId ? PITCH_COPY.sendNote : PITCH_COPY.needsContact}</p>
              <Button variant="secondary" size="sm" className="self-start" onClick={saveToOutreach} disabled={!contactId || saving}>
                {saving ? (
                  <ThreeDotLoader label={PITCH_COPY.saving} />
                ) : (
                  <>
                    <Send size={ICON_SIZE.button} />
                    {PITCH_COPY.saveToOutreach}
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function CopyButton({ copied, onClick, withLabel }: { copied: boolean; onClick: () => void; withLabel?: boolean }) {
  const Icon = copied ? Check : Copy;
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-label={withLabel ? undefined : copied ? PITCH_COPY.copied : PITCH_COPY.copy}
      className={withLabel ? undefined : 'mb-1.5'}
    >
      <Icon size={ICON_SIZE.button} />
      {withLabel && (copied ? PITCH_COPY.copied : PITCH_COPY.copy)}
    </Button>
  );
}
