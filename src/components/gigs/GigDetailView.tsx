'use client';

import { ArrowLeft, Mail, Megaphone, Pencil, Phone, Plus, Send, Share2, Sparkles, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, useTransition } from 'react';
import { MANAGER_PROMPT_PARAM } from '@config/ai';
import { MAILTO_PREFIX, TEL_PREFIX } from '@config/contacts';
import { GIG_COPY, LEDGER_COPY, OUTREACH_COPY, SOCIAL_PROMOTE_COPY } from '@config/copy';
import { BASE_CURRENCY, FINANCE_TABS, LEDGER_PARAMS } from '@config/finance';
import { GIG_BILLINGS, GIG_LEDGER_DEFAULTS, GIG_STATUSES, GIGS_TABS, VENUE_ROUTE_PREFIX } from '@config/gigs';
import { getNavSection } from '@/lib/navigation';
import { ICON_SIZE } from '@config/ui_config';
import type { GigStatus, TransactionKind } from '@/generated/prisma/enums';
import { TransactionForm } from '@/components/finance/TransactionForm';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { StatTile } from '@/components/ui/StatTile';
import { cn } from '@/lib/cn';
import { formatClock, formatDay, formatLongDay, formatMoney, formatNumber } from '@/lib/format';
import { dealInfo, estimatePayout, isUpcoming, sellThrough, statusInfo } from '@/lib/gigs/gigs';
import { newCampaignHref } from '@/lib/outreach/outreach';
import { socialCreateHref } from '@/lib/social/posts';
import type { TransactionView } from '@/server/finance/queries';
import { deleteGigAction, setGigStatusAction } from '@/server/gigs/actions';
import type { BookingContactOption, GigView, VenueOption } from '@/server/gigs/queries';
import { GigDialog, type GigDialogTarget } from './GigDialog';
import { GigStatusChip } from './GigStatusChip';
import { PitchDialog, type PitchContact } from './PitchDialog';

const SHOWS_HREF = GIGS_TABS[0].href;
const LEDGER_HREF = FINANCE_TABS.find((t) => t.id === 'ledger')!.href;
const MANAGER_HREF = getNavSection('manager').href;

type MoneyDialog = { kind: TransactionKind } | { transaction: TransactionView } | null;

/** One gig: schedule, deal, money (linked ledger entries), contact, notes, and actions. */
export function GigDetailView({
  bandId,
  readOnly,
  gig,
  today,
  entries,
  venueContacts,
  epkPublished,
  venueOptions,
  contactOptions,
  releaseOptions,
  gigOptions,
}: {
  bandId: string;
  readOnly: boolean;
  gig: GigView;
  today: string;
  entries: TransactionView[];
  venueContacts: PitchContact[];
  epkPublished: boolean;
  venueOptions: VenueOption[];
  contactOptions: BookingContactOption[];
  releaseOptions: SelectOption[];
  gigOptions: SelectOption[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<GigDialogTarget>(null);
  const [money, setMoney] = useState<MoneyDialog>(null);
  const [pitching, setPitching] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const closeEdit = useCallback(() => setEditing(null), []);
  const closeMoney = useCallback(() => setMoney(null), []);

  const past = !isUpcoming(gig.date, today);
  const stale = past && statusInfo(gig.status).open;
  const deal = dealInfo(gig.dealType);
  const payout = estimatePayout(gig);
  const sold = sellThrough(gig.ticketsSold, gig.capacity);
  const billing = GIG_BILLINGS.find((b) => b.id === gig.billing)?.label ?? gig.billing;
  const gigMoney = (n: number | null) => (n === null ? null : formatMoney(n, gig.currency));

  function changeStatus(status: GigStatus) {
    setError(null);
    startTransition(async () => {
      const result = await setGigStatusAction(bandId, gig.id, status);
      if (!result.ok) setError(result.error);
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await deleteGigAction(bandId, gig.id);
      if (result.ok) router.push(SHOWS_HREF);
      else setError(result.error);
    });
  }

  const schedule: [string, string | null][] = [
    [GIG_COPY.schedule.loadIn, gig.loadIn && formatClock(gig.loadIn)],
    [GIG_COPY.schedule.doors, gig.doors && formatClock(gig.doors)],
    [GIG_COPY.schedule.setTime, gig.setTime && formatClock(gig.setTime)],
    [GIG_COPY.schedule.setLength, gig.setLengthMin === null ? null : GIG_COPY.minutes(gig.setLengthMin)],
  ];
  const dealRows: [string, string | null][] = [
    [GIG_COPY.dealRows.type, deal.label],
    [GIG_COPY.dealRows.billing, billing],
    [GIG_COPY.dealRows.fee, deal.fee ? gigMoney(gig.fee) : null],
    [GIG_COPY.dealRows.share, deal.percent && gig.dealPercent !== null ? GIG_COPY.percent(gig.dealPercent) : null],
    [GIG_COPY.dealRows.ticketPrice, gigMoney(gig.ticketPrice)],
    [GIG_COPY.dealRows.capacity, gig.capacity === null ? null : formatNumber(gig.capacity)],
    [GIG_COPY.dealRows.ticketsSold, gig.ticketsSold === null ? null : formatNumber(gig.ticketsSold)],
    [GIG_COPY.dealRows.sellThrough, sold === null ? null : GIG_COPY.percent(sold)],
    [GIG_COPY.dealRows.expected, gig.dealType === 'free' ? null : gigMoney(payout.expected)],
    [GIG_COPY.dealRows.atCapacity, gigMoney(payout.atCapacity)],
  ];

  const summary = [
    GIG_COPY.summaryLine(GIG_COPY.titleLabel, gig.name),
    GIG_COPY.summaryLine(GIG_COPY.dateLabel, formatLongDay(gig.date)),
    gig.venueName && GIG_COPY.summaryLine(GIG_COPY.venueLabel, [gig.venueName, gig.place].filter(Boolean).join(', ')),
    GIG_COPY.summaryLine(GIG_COPY.billingLabel, billing),
    gig.setTime && GIG_COPY.summaryLine(GIG_COPY.setTimeLabel, formatClock(gig.setTime)),
    gig.capacity !== null && GIG_COPY.summaryLine(GIG_COPY.capacityLabel, formatNumber(gig.capacity)),
    gig.ticketPrice !== null && GIG_COPY.summaryLine(GIG_COPY.ticketPriceLabel, formatMoney(gig.ticketPrice, gig.currency)),
  ]
    .filter(Boolean)
    .join('\n');
  const promoteHref = `${MANAGER_HREF}?${new URLSearchParams({ [MANAGER_PROMPT_PARAM]: GIG_COPY.promotePrompt(summary) })}`;
  const ledgerHref = `${LEDGER_HREF}?${new URLSearchParams({ [LEDGER_PARAMS.gig]: gig.id })}`;

  return (
    <div className="flex flex-col gap-8">
      <Link href={SHOWS_HREF} className="inline-flex w-fit items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={ICON_SIZE.button} />
        {GIG_COPY.back}
      </Link>
      {error && <Notice tone="danger">{error}</Notice>}

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className={cn('text-2xl font-semibold tracking-tight italic', gig.status === 'cancelled' && 'line-through')}>
              {gig.name}
            </h2>
            <p className="mt-1 text-sm text-fg-muted">{formatLongDay(gig.date)}</p>
            {gig.venueId ? (
              <Link href={`${VENUE_ROUTE_PREFIX}/${gig.venueId}`} className="text-sm text-fg-muted hover:text-fg hover:underline">
                {[gig.venueName, gig.place].filter(Boolean).join(' · ')}
              </Link>
            ) : (
              <p className="text-sm text-fg-subtle">{GIG_COPY.noVenueLine}</p>
            )}
          </div>
          {readOnly ? (
            <GigStatusChip status={gig.status} />
          ) : (
            <SelectField
              label={GIG_COPY.statusMenu}
              hideLabel
              options={GIG_STATUSES.map((s) => ({ value: s.id, label: s.label }))}
              value={gig.status}
              onChange={(e) => changeStatus(e.target.value as GigStatus)}
              disabled={pending}
              className="w-40"
            />
          )}
        </div>

        {!readOnly && stale && (
          <Notice tone="info" className="flex flex-wrap items-center justify-between gap-2">
            <span>{GIG_COPY.staleStatus}</span>
            <Button size="sm" variant="secondary" onClick={() => changeStatus('played')} disabled={pending}>
              {GIG_COPY.markPlayed}
            </Button>
          </Notice>
        )}
        {!readOnly && gig.status === 'played' && gig.ticketsSold === null && (
          <Notice tone="info" className="flex flex-wrap items-center justify-between gap-2">
            <span>{GIG_COPY.needsNumbers}</span>
            <Button size="sm" variant="secondary" onClick={() => setEditing({ gig })}>
              {GIG_COPY.addNumbers}
            </Button>
          </Notice>
        )}

        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setEditing({ gig })}>
              <Pencil size={ICON_SIZE.button} />
              {GIG_COPY.edit}
            </Button>
            {gig.venueId && statusInfo(gig.status).open && (
              <Button variant="secondary" size="sm" onClick={() => setPitching(true)}>
                <Sparkles size={ICON_SIZE.button} />
                {GIG_COPY.pitch}
              </Button>
            )}
            {!past && gig.status !== 'cancelled' && (
              <Link href={newCampaignHref('gig', gig.id)} className={buttonClasses('ghost', 'sm')}>
                <Send size={ICON_SIZE.button} />
                {OUTREACH_COPY.startCampaign}
              </Link>
            )}
            {!past && gig.status !== 'cancelled' && (
              <Link href={socialCreateHref('gig', gig.id)} className={buttonClasses('ghost', 'sm')}>
                <Share2 size={ICON_SIZE.button} />
                {SOCIAL_PROMOTE_COPY.gig}
              </Link>
            )}
            {!past && gig.status !== 'cancelled' && (
              <Link href={promoteHref} className={buttonClasses('ghost', 'sm')}>
                <Megaphone size={ICON_SIZE.button} />
                {GIG_COPY.promote}
              </Link>
            )}
            {confirming ? (
              <Button variant="danger" size="sm" onClick={remove} onBlur={() => setConfirming(false)} disabled={pending} autoFocus>
                {GIG_COPY.confirmRemove}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} title={GIG_COPY.removeHint}>
                <Trash2 size={ICON_SIZE.button} />
                {GIG_COPY.remove}
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold italic tracking-tight">{GIG_COPY.scheduleHeading}</h2>
          <Details rows={schedule} empty={GIG_COPY.scheduleEmpty} />
        </Card>
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold italic tracking-tight">{GIG_COPY.dealHeading}</h2>
          <Details rows={dealRows} empty={deal.label} />
        </Card>
      </div>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold italic tracking-tight">{GIG_COPY.moneyHeading}</h2>
          <div className="flex flex-wrap gap-2">
            {!readOnly && (
              <>
                <Button size="sm" variant="secondary" onClick={() => setMoney({ kind: 'revenue' })}>
                  <Plus size={ICON_SIZE.button} />
                  {GIG_COPY.addIncome}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setMoney({ kind: 'expense' })}>
                  <Plus size={ICON_SIZE.button} />
                  {GIG_COPY.addCost}
                </Button>
              </>
            )}
            {entries.length > 0 && (
              <Link href={ledgerHref} className={buttonClasses('ghost', 'sm')}>
                {GIG_COPY.viewInLedger}
              </Link>
            )}
          </div>
        </div>
        {entries.length === 0 ? (
          <p className="text-sm text-fg-muted">{GIG_COPY.moneyEmpty}</p>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-3">
              <StatTile label={GIG_COPY.moneyIncome} value={formatMoney(gig.money?.income ?? 0, BASE_CURRENCY)} />
              <StatTile label={GIG_COPY.moneyCosts} value={formatMoney(gig.money?.costs ?? 0, BASE_CURRENCY)} />
              <StatTile label={GIG_COPY.moneyNet} value={formatMoney(gig.money?.net ?? 0, BASE_CURRENCY)} />
            </dl>
            <ul className="divide-y divide-line">
              {entries.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.description}</p>
                    <p className="truncate text-xs text-fg-subtle">
                      {[formatDay(new Date(`${t.date}T00:00:00Z`)), t.categoryLabel, t.payee].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <p className={cn('shrink-0 text-sm font-semibold tabular-nums', t.kind === 'revenue' && 'text-green')}>
                    {LEDGER_COPY.signedAmount(t.kind, formatMoney(t.baseAmount, BASE_CURRENCY))}
                  </p>
                  {!readOnly && (
                    <Button variant="ghost" size="sm" onClick={() => setMoney({ transaction: t })} aria-label={LEDGER_COPY.editLabel(t.description)}>
                      <Pencil size={ICON_SIZE.button} />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold italic tracking-tight">{GIG_COPY.contactHeading}</h2>
          {gig.bookingContact ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{gig.bookingContact.name}</p>
                <p className="truncate text-xs text-fg-muted">
                  {[gig.bookingContact.organization, gig.bookingContact.email, gig.bookingContact.phone].filter(Boolean).join(' · ')}
                </p>
              </div>
              {gig.bookingContact.email && (
                <a href={`${MAILTO_PREFIX}${gig.bookingContact.email}`} className={buttonClasses('ghost', 'sm')}>
                  <Mail size={ICON_SIZE.button} />
                  {GIG_COPY.email}
                </a>
              )}
              {gig.bookingContact.phone && (
                <a href={`${TEL_PREFIX}${gig.bookingContact.phone}`} className={buttonClasses('ghost', 'sm')}>
                  <Phone size={ICON_SIZE.button} />
                  {GIG_COPY.call}
                </a>
              )}
            </div>
          ) : (
            <p className="text-sm text-fg-muted">{GIG_COPY.noContactYet}</p>
          )}
        </Card>
        {gig.notes && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold italic tracking-tight">{GIG_COPY.notesHeading}</h2>
            <p className="text-sm whitespace-pre-line text-fg-muted">{gig.notes}</p>
          </Card>
        )}
      </div>

      {!readOnly && (
        <>
          <GigDialog bandId={bandId} target={editing} venues={venueOptions} contacts={contactOptions} onClose={closeEdit} />
          <Modal
            open={money !== null}
            onOpenChange={(open) => !open && closeMoney()}
            title={money && 'transaction' in money ? LEDGER_COPY.dialogEditTitle : LEDGER_COPY.dialogAddTitle}
          >
            {money && (
              <TransactionForm
                bandId={bandId}
                transaction={'transaction' in money ? money.transaction : null}
                releaseOptions={releaseOptions}
                gigOptions={gigOptions}
                defaultKind={'kind' in money ? money.kind : 'revenue'}
                defaults={
                  'kind' in money
                    ? { category: GIG_LEDGER_DEFAULTS[money.kind], date: gig.date, gigId: gig.id, currency: gig.currency }
                    : undefined
                }
                onDone={closeMoney}
              />
            )}
          </Modal>
          {pitching && gig.venueId && (
            <PitchDialog
              bandId={bandId}
              open={pitching}
              onOpenChange={setPitching}
              venue={{ id: gig.venueId, name: gig.venueName ?? gig.name }}
              gigId={gig.id}
              contacts={venueContacts}
              defaultContactId={gig.bookingContact?.id ?? venueContacts[0]?.id ?? null}
              epkPublished={epkPublished}
            />
          )}
        </>
      )}
    </div>
  );
}

function Details({ rows, empty }: { rows: [string, string | null][]; empty: string }) {
  const shown = rows.filter(([, value]) => value);
  if (shown.length === 0) return <p className="text-sm text-fg-muted">{empty}</p>;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
      {shown.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-fg-subtle">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
