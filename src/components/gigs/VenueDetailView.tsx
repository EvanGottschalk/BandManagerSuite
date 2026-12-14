'use client';

import { ArrowLeft, CalendarPlus, ExternalLink, Mail, Pencil, Phone, Plus, Sparkles, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, useTransition } from 'react';
import { CONTACT_TYPES, MAILTO_PREFIX, TEL_PREFIX } from '@config/contacts';
import { CONTACT_COPY, GIG_COPY, VENUE_COPY } from '@config/copy';
import { VENUE_ROUTE_PREFIX } from '@config/gigs';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { StatTile } from '@/components/ui/StatTile';
import { formatNumber } from '@/lib/format';
import { sellThrough, summarizePerformance } from '@/lib/gigs/gigs';
import { deleteContactAction, deleteVenueAction } from '@/server/gigs/actions';
import type { BookingContactOption, ContactView, VenueDetail, VenueOption } from '@/server/gigs/queries';
import { ContactForm } from './ContactForm';
import { GigDialog, type GigDialogTarget } from './GigDialog';
import { GigListItem } from './GigListItem';
import { PitchDialog } from './PitchDialog';
import { VenueForm } from './VenueForm';

/** One venue: details, booking contacts, past draw, and every show there. */
export function VenueDetailView({
  bandId,
  readOnly,
  venue,
  today,
  epkPublished,
  venueOptions,
  contactOptions,
}: {
  bandId: string;
  readOnly: boolean;
  venue: VenueDetail;
  today: string;
  epkPublished: boolean;
  venueOptions: VenueOption[];
  contactOptions: BookingContactOption[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [contact, setContact] = useState<ContactView | 'new' | null>(null);
  const [gigDialog, setGigDialog] = useState<GigDialogTarget>(null);
  const [pitching, setPitching] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const closeEdit = useCallback(() => setEditing(false), []);
  const closeContact = useCallback(() => setContact(null), []);
  const closeGig = useCallback(() => setGigDialog(null), []);
  const onSaved = useCallback(() => {
    setEditing(false);
    router.refresh();
  }, [router]);

  const played = venue.gigs.filter((g) => g.status === 'played');
  const perf = summarizePerformance(played, 0);
  const best = played.reduce<(typeof played)[number] | null>(
    (top, g) => (g.ticketsSold !== null && (top === null || g.ticketsSold > top.ticketsSold!) ? g : top),
    null,
  );
  const bestSold = best ? sellThrough(best.ticketsSold, best.capacity) : null;

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await deleteVenueAction(bandId, venue.id);
      if (result.ok) router.push(VENUE_ROUTE_PREFIX);
      else setError(result.error);
    });
  }

  const details: [string, string | null][] = [
    [VENUE_COPY.details.capacity, venue.capacity === null ? null : formatNumber(venue.capacity)],
    [VENUE_COPY.details.address, venue.address],
  ];

  return (
    <div className="flex flex-col gap-8">
      <Link href={VENUE_ROUTE_PREFIX} className="inline-flex w-fit items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={ICON_SIZE.button} />
        {VENUE_COPY.back}
      </Link>
      {error && <Notice tone="danger">{error}</Notice>}

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight italic">{venue.name}</h2>
          {venue.place && <p className="mt-1 text-sm text-fg-muted">{venue.place}</p>}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:max-w-md">
          {details
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-fg-subtle">{label}</dt>
                <dd className="tabular-nums">{value}</dd>
              </div>
            ))}
        </dl>
        {venue.notes && <p className="max-w-2xl text-sm whitespace-pre-line text-fg-muted">{venue.notes}</p>}
        <div className="flex flex-wrap gap-2">
          {venue.website && (
            <a href={venue.website} target="_blank" rel="noreferrer" className={buttonClasses('ghost', 'sm')}>
              <ExternalLink size={ICON_SIZE.button} />
              {VENUE_COPY.openWebsite}
            </a>
          )}
          {!readOnly && (
            <>
              <Button size="sm" onClick={() => setGigDialog({ gig: null, venueId: venue.id })}>
                <CalendarPlus size={ICON_SIZE.button} />
                {VENUE_COPY.addGigHere}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setPitching(true)}>
                <Sparkles size={ICON_SIZE.button} />
                {GIG_COPY.pitch}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                <Pencil size={ICON_SIZE.button} />
                {VENUE_COPY.edit}
              </Button>
              {confirming ? (
                <Button variant="danger" size="sm" onClick={remove} onBlur={() => setConfirming(false)} disabled={pending} autoFocus>
                  {VENUE_COPY.confirmRemove}
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} title={VENUE_COPY.removeHint}>
                  <Trash2 size={ICON_SIZE.button} />
                  {VENUE_COPY.remove}
                </Button>
              )}
            </>
          )}
        </div>
      </section>

      {played.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={VENUE_COPY.tiles.played} value={formatNumber(played.length)} />
          <StatTile label={VENUE_COPY.tiles.avgTurnout} value={perf.avgAttendance === null ? VENUE_COPY.none : formatNumber(perf.avgAttendance)} />
          <StatTile label={VENUE_COPY.tiles.avgSold} value={perf.avgSellThrough === null ? VENUE_COPY.none : GIG_COPY.percent(perf.avgSellThrough)} />
          <StatTile
            label={VENUE_COPY.tiles.best}
            value={best === null ? VENUE_COPY.none : formatNumber(best.ticketsSold!)}
            detail={bestSold === null ? undefined : GIG_COPY.percent(bestSold)}
          />
        </dl>
      )}

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold italic tracking-tight">{VENUE_COPY.contactsHeading}</h2>
          {!readOnly && (
            <Button variant="secondary" size="sm" onClick={() => setContact('new')}>
              <Plus size={ICON_SIZE.button} />
              {VENUE_COPY.addContact}
            </Button>
          )}
        </div>
        {venue.contacts.length === 0 ? (
          <p className="text-sm text-fg-muted">{VENUE_COPY.contactsEmpty}</p>
        ) : (
          <ul className="divide-y divide-line">
            {venue.contacts.map((c) => (
              <ContactRow key={c.id} bandId={bandId} contact={c} readOnly={readOnly} onEdit={() => setContact(c)} />
            ))}
          </ul>
        )}
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold italic tracking-tight">{VENUE_COPY.showsHeading}</h2>
        {venue.gigs.length === 0 ? (
          <p className="text-sm text-fg-muted">{VENUE_COPY.showsEmpty}</p>
        ) : (
          <Card className="p-0 sm:p-0">
            <ul className="divide-y divide-line">
              {venue.gigs.map((g) => (
                <li key={g.id}>
                  <GigListItem gig={g} today={today} showVenue={false} />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {!readOnly && (
        <>
          <Modal open={editing} onOpenChange={setEditing} title={VENUE_COPY.dialogEditTitle}>
            {editing && <VenueForm bandId={bandId} venue={venue} onSaved={onSaved} onCancel={closeEdit} />}
          </Modal>
          <Modal
            open={contact !== null}
            onOpenChange={(open) => !open && closeContact()}
            title={contact === 'new' ? CONTACT_COPY.dialogAddTitle : CONTACT_COPY.dialogEditTitle}
          >
            {contact && (
              <ContactForm bandId={bandId} venueId={venue.id} contact={contact === 'new' ? null : contact} onDone={closeContact} />
            )}
          </Modal>
          <GigDialog bandId={bandId} target={gigDialog} venues={venueOptions} contacts={contactOptions} onClose={closeGig} />
          {pitching && (
            <PitchDialog
              bandId={bandId}
              open={pitching}
              onOpenChange={setPitching}
              venue={{ id: venue.id, name: venue.name }}
              gigId={null}
              contacts={venue.contacts}
              defaultContactId={venue.contacts[0]?.id ?? null}
              epkPublished={epkPublished}
            />
          )}
        </>
      )}
    </div>
  );
}

function ContactRow({ bandId, contact, readOnly, onEdit }: { bandId: string; contact: ContactView; readOnly: boolean; onEdit: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const role = CONTACT_TYPES.find((t) => t.id === contact.type)?.label;

  function remove() {
    startTransition(async () => {
      const result = await deleteContactAction(bandId, contact.id);
      if (!result.ok) setError(result.error);
      setConfirming(false);
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{contact.name}</p>
        <p className="truncate text-xs text-fg-muted">{[role, contact.organization, contact.email, contact.phone].filter(Boolean).join(' · ')}</p>
        {contact.notes && <p className="mt-1 text-xs whitespace-pre-line text-fg-subtle">{contact.notes}</p>}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
      <div className="flex items-center gap-1">
        {contact.email && (
          <a href={`${MAILTO_PREFIX}${contact.email}`} className={buttonClasses('ghost', 'sm')} aria-label={CONTACT_COPY.emailAction(contact.name)}>
            <Mail size={ICON_SIZE.button} />
          </a>
        )}
        {contact.phone && (
          <a href={`${TEL_PREFIX}${contact.phone}`} className={buttonClasses('ghost', 'sm')} aria-label={CONTACT_COPY.callAction(contact.name)}>
            <Phone size={ICON_SIZE.button} />
          </a>
        )}
        {!readOnly && (
          <>
            <Button variant="ghost" size="sm" onClick={onEdit} aria-label={CONTACT_COPY.editLabel(contact.name)}>
              <Pencil size={ICON_SIZE.button} />
            </Button>
            {confirming ? (
              <Button variant="danger" size="sm" onClick={remove} onBlur={() => setConfirming(false)} disabled={pending} autoFocus>
                {CONTACT_COPY.confirmRemove}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} aria-label={CONTACT_COPY.removeLabel(contact.name)}>
                <Trash2 size={ICON_SIZE.button} />
              </Button>
            )}
          </>
        )}
      </div>
    </li>
  );
}
