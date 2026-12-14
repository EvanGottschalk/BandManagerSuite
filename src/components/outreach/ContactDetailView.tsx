'use client';

import { ArrowLeft, Ban, Globe, Mail, Pencil, Phone, Trash2, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, useTransition } from 'react';
import { CONTACT_TYPES } from '@config/contacts';
import { CONTACT_DETAIL_COPY as COPY, OUTREACH_CONTACTS_COPY } from '@config/copy';
import { VENUE_ROUTE_PREFIX } from '@config/gigs';
import { CAMPAIGN_PARAMS, CAMPAIGN_ROUTE_PREFIX, DIRECT_CONTACTS_ROUTE } from '@config/outreach';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { formatDay } from '@/lib/format';
import { addToCampaignAction, deleteOutreachContactAction, setOptedOutAction } from '@/server/outreach/actions';
import type { ContactThreadView, OutreachContactView } from '@/server/outreach/queries';
import { OutreachContactDialog, type ContactDialogTarget } from './OutreachContactDialog';
import { StageChip } from './StageChip';

type Contact = OutreachContactView & { threads: ContactThreadView[] };

/** One contact: details, do-not-contact, and every campaign they're in. */
export function ContactDetailView({
  bandId,
  readOnly,
  contact,
  campaigns,
}: {
  bandId: string;
  readOnly: boolean;
  contact: Contact;
  campaigns: SelectOption[]; // Active campaigns they're not in yet
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<ContactDialogTarget>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => setDialog(null), []);
  const type = CONTACT_TYPES.find((t) => t.id === contact.type)?.label ?? contact.type;

  function toggleOptOut() {
    setError(null);
    startTransition(async () => {
      const r = await setOptedOutAction(bandId, contact.id, !contact.optedOut);
      if (!r.ok) setError(r.error);
    });
  }

  function remove() {
    startTransition(async () => {
      const r = await deleteOutreachContactAction(bandId, contact.id);
      if (r.ok) router.push(DIRECT_CONTACTS_ROUTE);
      else setError(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <Link href={DIRECT_CONTACTS_ROUTE} className="inline-flex items-center gap-1.5 self-start text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={ICON_SIZE.button} />
        {COPY.back}
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold italic tracking-tight">{contact.name}</h2>
          <p className="text-sm text-fg-muted">{[type, contact.organization, contact.location].filter(Boolean).join(' · ')}</p>
          {contact.venueId && contact.venueName && (
            <Link href={`${VENUE_ROUTE_PREFIX}/${contact.venueId}`} className="text-sm text-fg-muted hover:text-fg hover:underline">
              {COPY.venue(contact.venueName)}
            </Link>
          )}
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDialog({ contact })}>
              <Pencil size={ICON_SIZE.button} />
              {COPY.edit}
            </Button>
            <Button variant="ghost" size="sm" onClick={toggleOptOut} disabled={pending}>
              {contact.optedOut ? <UserCheck size={ICON_SIZE.button} /> : <Ban size={ICON_SIZE.button} />}
              {contact.optedOut ? COPY.optIn : COPY.optOut}
            </Button>
            {confirmDelete ? (
              <Button variant="danger" size="sm" onClick={remove} onBlur={() => setConfirmDelete(false)} autoFocus disabled={pending} title={COPY.removeHint}>
                {COPY.confirmRemove}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} title={COPY.removeHint}>
                <Trash2 size={ICON_SIZE.button} />
                {COPY.remove}
              </Button>
            )}
          </div>
        )}
      </div>

      {contact.optedOut && <Notice tone="info">{COPY.optedOut}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="flex flex-col gap-4">
          {(contact.email || contact.phone || contact.website) && (
            <div className="flex flex-wrap gap-2">
              {contact.email && (
                <a href={`mailto:${contact.email}`} className={buttonClasses('secondary', 'sm')} title={contact.email}>
                  <Mail size={ICON_SIZE.button} />
                  {COPY.email}
                </a>
              )}
              {contact.phone && (
                <a href={`tel:${contact.phone}`} className={buttonClasses('secondary', 'sm')} title={contact.phone}>
                  <Phone size={ICON_SIZE.button} />
                  {COPY.call}
                </a>
              )}
              {contact.website && (
                <a href={contact.website} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
                  <Globe size={ICON_SIZE.button} />
                  {COPY.website}
                </a>
              )}
            </div>
          )}
          {contact.email && <p className="text-sm break-all text-fg-muted">{contact.email}</p>}
          <Facts label={COPY.genres} items={contact.genres} />
          <Facts label={COPY.tags} items={contact.tags} />
          {contact.notes && (
            <div>
              <h3 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">{COPY.notes}</h3>
              <p className="mt-1 text-sm whitespace-pre-line">{contact.notes}</p>
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-4">
          <h3 className="font-semibold">{COPY.campaignsHeading}</h3>
          {contact.threads.length === 0 ? (
            <p className="text-sm text-fg-muted">{COPY.noCampaigns}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {contact.threads.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0">
                  <div className="min-w-0">
                    <Link href={`${CAMPAIGN_ROUTE_PREFIX}/${t.campaignId}`} className="block truncate text-sm font-medium hover:underline">
                      {t.campaignName}
                    </Link>
                    <p className="text-xs text-fg-muted">
                      {[
                        t.archived ? COPY.archived : null,
                        COPY.messages(t.messages),
                        t.followUpOn ? COPY.followUp(formatDay(new Date(`${t.followUpOn}T00:00:00Z`))) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {t.lastSentAt && (
                      <p className="text-xs text-fg-subtle">
                        <LocalDateTime iso={t.lastSentAt} format={COPY.lastSent} />
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StageChip stage={t.stage} />
                    <Link
                      href={`${CAMPAIGN_ROUTE_PREFIX}/${t.campaignId}?${CAMPAIGN_PARAMS.thread}=${t.id}`}
                      className={buttonClasses('ghost', 'sm')}
                    >
                      {COPY.openConversation}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {!readOnly && !contact.optedOut && <AddToCampaign bandId={bandId} contactId={contact.id} campaigns={campaigns} />}
        </Card>
      </div>
      <OutreachContactDialog bandId={bandId} target={dialog} onClose={close} />
    </div>
  );
}

function Facts({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">{label}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item} className="rounded-full border border-line px-2.5 py-0.5 text-xs">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AddToCampaign({ bandId, contactId, campaigns }: { bandId: string; contactId: string; campaigns: SelectOption[] }) {
  const [campaignId, setCampaignId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (campaigns.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <div className="flex flex-wrap items-end gap-2">
        <SelectField
          label={COPY.addToCampaign}
          options={[{ value: '', label: OUTREACH_CONTACTS_COPY.pickCampaign }, ...campaigns]}
          value={campaignId}
          onChange={(e) => setCampaignId(e.target.value)}
          className="min-w-56 flex-1"
        />
        <Button
          variant="secondary"
          disabled={!campaignId || pending}
          className="mb-0.5"
          onClick={() =>
            startTransition(async () => {
              const r = await addToCampaignAction(bandId, campaignId, { ids: [contactId] });
              if (r.ok) setCampaignId('');
              else setError(r.error);
            })
          }
        >
          {pending ? <ThreeDotLoader label={OUTREACH_CONTACTS_COPY.addToCampaign} /> : OUTREACH_CONTACTS_COPY.addToCampaign}
        </Button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
