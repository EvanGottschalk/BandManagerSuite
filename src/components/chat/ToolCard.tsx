'use client';

import { ArrowRight, CalendarDays, Check, Mail, Megaphone, NotebookPen, ReceiptText, Search, UserPlus, Users, X } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MANAGER_NOTE_KINDS } from '@config/ai';
import { CONTACT_TYPES } from '@config/contacts';
import { CHAT_COPY, GIG_COPY, GIGS_COPY, LEDGER_COPY, NOTES_COPY, OUTREACH_COPY, TOOL_CARD_COPY } from '@config/copy';
import { CAMPAIGN_GOALS } from '@config/outreach';
import { BASE_CURRENCY, TRANSACTION_KINDS } from '@config/finance';
import { GIG_BILLINGS, GIG_DEFAULTS, GIG_STATUSES } from '@config/gigs';
import { SOCIAL_PLATFORMS } from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import type { GigStatus, TransactionKind } from '@/generated/prisma/enums';
import { Button, buttonClasses } from '@/components/ui/Button';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import type { ChatPart } from '@/lib/ai/chat';
import { cn } from '@/lib/cn';
import { categoryLabel } from '@/lib/finance/summary';
import { formatClock, formatDay, formatMoney } from '@/lib/format';

type ToolPart = Extract<ChatPart, { type: 'tool' }>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNoteKind = (v: unknown): v is (typeof MANAGER_NOTE_KINDS)[number] =>
  typeof v === 'string' && (MANAGER_NOTE_KINDS as readonly string[]).includes(v);

/**
 * A tool call inside an assistant reply. `onDecide` is passed only when the user can
 * confirm or decline it right now; `decision` is their choice while other calls still wait.
 */
export function ToolCard({
  part,
  decision,
  onDecide,
}: {
  part: ToolPart;
  decision?: boolean;
  onDecide?: (approve: boolean) => void;
}) {
  if (part.name === 'link_to_page') return <PageLinkCard part={part} />;
  if (part.name === 'save_manager_note') return <NoteCard part={part} decision={decision} onDecide={onDecide} />;
  if (part.name === 'add_transaction') return <TransactionCard part={part} decision={decision} onDecide={onDecide} />;
  if (part.name === 'create_gig') return <GigCard part={part} decision={decision} onDecide={onDecide} />;
  if (part.name === 'add_contact') return <ContactCard part={part} decision={decision} onDecide={onDecide} />;
  if (part.name === 'create_campaign') return <CampaignCard part={part} decision={decision} onDecide={onDecide} />;
  if (part.name === 'add_to_campaign') return <AddToCampaignCard part={part} decision={decision} onDecide={onDecide} />;
  if (part.name === 'save_outreach_draft') return <OutreachDraftCard part={part} decision={decision} onDecide={onDecide} />;
  if (part.name === 'save_social_posts') return <SocialPostsCard part={part} decision={decision} onDecide={onDecide} />;
  return <LookupChip part={part} />;
}

const inputText = (part: ToolPart, key: string) => {
  const input = isRecord(part.input) ? part.input : {};
  return typeof input[key] === 'string' ? (input[key] as string) : null;
};
const savedHref = (part: ToolPart) => {
  const data = isRecord(part.data) ? part.data : null;
  return part.status === 'ok' && typeof data?.href === 'string' && data.href.startsWith('/') ? data.href : null;
};

function OpenLink({ href, label }: { href: string | null; label: string }) {
  if (!href) return null;
  return (
    <Link href={href} className={buttonClasses('secondary', 'sm', 'self-start')}>
      {label}
      <ArrowRight size={ICON_SIZE.button} />
    </Link>
  );
}

/** A contact the AI wants to add. */
function ContactCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const type = CONTACT_TYPES.find((t) => t.id === input.type)?.label ?? null;
  const list = (key: string) => (Array.isArray(input[key]) ? (input[key] as unknown[]).filter((v) => typeof v === 'string').join(', ') : null);
  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<UserPlus size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.add_contact}
      badge={type}
    >
      <p className="text-sm font-medium">{inputText(part, 'name')}</p>
      <p className="text-xs text-fg-muted">
        {[inputText(part, 'organization'), inputText(part, 'email'), inputText(part, 'location'), list('genres')].filter(Boolean).join(' · ')}
      </p>
      {inputText(part, 'notes') && <p className="text-xs text-fg-muted">{inputText(part, 'notes')}</p>}
      <OpenLink href={savedHref(part)} label={TOOL_CARD_COPY.openContact} />
    </ActionCard>
  );
}

/** A campaign the AI wants to create. */
function CampaignCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const goal = CAMPAIGN_GOALS.find((g) => g.id === input.goal)?.label ?? null;
  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<Megaphone size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.create_campaign}
      badge={goal}
    >
      <p className="text-sm font-medium">{inputText(part, 'name')}</p>
      {inputText(part, 'release') && <p className="text-xs text-fg-muted">{OUTREACH_COPY.forRelease(inputText(part, 'release')!)}</p>}
      {inputText(part, 'brief') && <p className="text-xs whitespace-pre-line text-fg-muted">{inputText(part, 'brief')}</p>}
      <OpenLink href={savedHref(part)} label={TOOL_CARD_COPY.openCampaign} />
    </ActionCard>
  );
}

/** Contacts the AI wants to add to a campaign. */
function AddToCampaignCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const count = Array.isArray(input.contactIds) ? input.contactIds.length : 0;
  const campaign = inputText(part, 'campaign');
  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<Users size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.add_to_campaign}
      badge={TOOL_CARD_COPY.addToCampaignCount(count)}
    >
      {campaign && <p className="text-sm">{TOOL_CARD_COPY.intoCampaign(campaign)}</p>}
      <OpenLink href={savedHref(part)} label={TOOL_CARD_COPY.openCampaign} />
    </ActionCard>
  );
}

/** An email the AI wants to save as a draft (never sent from here). */
function OutreachDraftCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const kind = input.kind === 'follow_up' || input.kind === 'pitch' ? TOOL_CARD_COPY.draftKinds[input.kind] : null;
  const campaign = inputText(part, 'campaign');
  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<Mail size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.save_outreach_draft}
      badge={kind}
    >
      {campaign && <p className="text-xs text-fg-muted">{TOOL_CARD_COPY.intoCampaign(campaign)}</p>}
      <p className="text-sm font-medium">{inputText(part, 'subject')}</p>
      <p className="line-clamp-6 text-sm whitespace-pre-line text-fg-muted">{inputText(part, 'body')}</p>
      <OpenLink href={savedHref(part)} label={TOOL_CARD_COPY.openDraft} />
    </ActionCard>
  );
}

/** Social posts the AI wants to save as drafts (they wait in Needs review; never published from here). */
function SocialPostsCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const posts = (Array.isArray(input.posts) ? input.posts : []).filter(isRecord);
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<Megaphone size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.save_social_posts}
      badge={TOOL_CARD_COPY.socialPostCount(posts.length)}
    >
      <ul className="flex flex-col gap-3">
        {posts.map((p, i) => (
          <li key={i} className="flex flex-col gap-1 border-l-2 border-line pl-3">
            <span className="text-xs font-medium text-fg-muted">
              {SOCIAL_PLATFORMS.find((s) => s.id === p.platform)?.label ?? str(p.platform)}
              {str(p.plannedFor) && ` · ${TOOL_CARD_COPY.plannedFor} ${str(p.plannedFor)!.slice(0, 16).replace('T', ' ')}`}
            </span>
            {str(p.title) && <span className="text-sm font-medium">{str(p.title)}</span>}
            <p className="line-clamp-4 text-sm whitespace-pre-line text-fg-muted">{str(p.caption)}</p>
          </li>
        ))}
      </ul>
      <OpenLink href={savedHref(part)} label={TOOL_CARD_COPY.openPosts} />
    </ActionCard>
  );
}

const isGigStatus = (v: unknown): v is GigStatus => GIG_STATUSES.some((s) => s.id === v);

/** A gig the AI wants to add: date, venue, status, slot, and deal. Links to it once saved. */
function GigCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : null);
  const num = (key: string) => (typeof input[key] === 'number' ? (input[key] as number) : null);
  const status = isGigStatus(input.status) ? input.status : GIG_DEFAULTS.status;
  const date = text('date');
  const currency = text('currency') ?? BASE_CURRENCY;
  const fee = num('fee');
  const percent = num('dealPercent');
  const billing = GIG_BILLINGS.find((b) => b.id === input.billing)?.label;
  const data = isRecord(part.data) ? part.data : null;
  const href = part.status === 'ok' && typeof data?.href === 'string' && data.href.startsWith('/') ? data.href : null;

  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<CalendarDays size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.create_gig}
      badge={GIG_STATUSES.find((s) => s.id === status)!.label}
    >
      <p className="text-sm font-medium">
        {date && DAY_TEXT.test(date)
          ? GIG_COPY.optionLabel(formatDay(new Date(`${date}T00:00:00Z`)), text('title') ?? text('venue') ?? GIG_COPY.untitled)
          : (text('title') ?? text('venue') ?? GIG_COPY.untitled)}
      </p>
      <p className="text-xs text-fg-muted">
        {[
          text('title') ? text('venue') : null,
          text('city'),
          billing,
          text('setTime') && GIGS_COPY.setAt(formatClock(text('setTime')!)),
          fee !== null ? formatMoney(fee, currency) : percent !== null ? GIG_COPY.percent(percent) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {href && (
        <Link href={href} className={buttonClasses('secondary', 'sm', 'self-start')}>
          {TOOL_CARD_COPY.openGig}
          <ArrowRight size={ICON_SIZE.button} />
        </Link>
      )}
    </ActionCard>
  );
}

function PageLinkCard({ part }: { part: ToolPart }) {
  const data = isRecord(part.data) ? part.data : null;
  const href = typeof data?.href === 'string' && data.href.startsWith('/') ? data.href : null;
  if (part.status !== 'ok' || !href) return null;
  return (
    <Link href={href} className={buttonClasses('secondary', 'sm', 'my-1 self-start')}>
      {typeof data?.label === 'string' ? data.label : TOOL_CARD_COPY.link_to_page}
      <ArrowRight size={ICON_SIZE.button} />
    </Link>
  );
}

function LookupChip({ part }: { part: ToolPart }) {
  const value = part.name in TOOL_CARD_COPY ? TOOL_CARD_COPY[part.name as keyof typeof TOOL_CARD_COPY] : null;
  const label = typeof value === 'string' ? value : TOOL_CARD_COPY.unknown;
  return (
    <p className="my-1 inline-flex items-center gap-2 self-start rounded-full border border-line px-3 py-1 text-xs text-fg-muted">
      <Search size={ICON_SIZE.chip} />
      <span>{label}</span>
      {part.status === 'running' ? (
        <ThreeDotLoader label={CHAT_COPY.toolStatus.running} />
      ) : (
        part.status !== 'ok' && <span className="text-danger">{CHAT_COPY.toolStatus[part.status]}</span>
      )}
    </p>
  );
}

type DecisionProps = { part: ToolPart; decision?: boolean; onDecide?: (approve: boolean) => void };

function NoteCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const kind = isNoteKind(input.kind) ? input.kind : null;
  const text = typeof input.text === 'string' ? input.text : '';

  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<NotebookPen size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.save_manager_note}
      badge={kind ? NOTES_COPY.kinds[kind] : null}
    >
      <p className="text-sm">{text}</p>
    </ActionCard>
  );
}

const isKind = (v: unknown): v is TransactionKind => TRANSACTION_KINDS.some((k) => k.id === v);

/** A ledger entry the AI wants to add: kind, amount, category, date, description. */
function TransactionCard({ part, decision, onDecide }: DecisionProps) {
  const input = isRecord(part.input) ? part.input : {};
  const kind = isKind(input.kind) ? input.kind : null;
  const amount = typeof input.amount === 'number' ? input.amount : null;
  const currency = typeof input.currency === 'string' ? input.currency : BASE_CURRENCY;
  const category = kind && typeof input.category === 'string' ? categoryLabel(kind, input.category) : null;
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : null);
  const date = text('date');

  return (
    <ActionCard
      part={part}
      decision={decision}
      onDecide={onDecide}
      icon={<ReceiptText size={ICON_SIZE.button} className="text-purple" />}
      title={TOOL_CARD_COPY.add_transaction}
      badge={kind ? TRANSACTION_KINDS.find((k) => k.id === kind)!.label : null}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium">{text('description')}</p>
        {amount !== null && kind && (
          <p className={cn('font-semibold tabular-nums', kind === 'revenue' && 'text-green')}>
            {LEDGER_COPY.signedAmount(kind, formatMoney(amount, currency))}
          </p>
        )}
      </div>
      <p className="text-xs text-fg-muted">
        {[date && DAY_TEXT.test(date) ? formatDay(new Date(`${date}T00:00:00Z`)) : null, category, text('payee'), text('release')]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </ActionCard>
  );
}

const DAY_TEXT = /^\d{4}-\d{2}-\d{2}$/;

/** Shared frame for write actions the user confirms or declines. */
function ActionCard({
  part,
  decision,
  onDecide,
  icon,
  title,
  badge,
  children,
}: DecisionProps & { icon: ReactNode; title: string; badge: string | null; children: ReactNode }) {
  const done = part.status === 'ok';
  return (
    <div
      className={cn(
        'my-2 flex flex-col gap-3 rounded-card border-brand p-4',
        part.status === 'pending' ? 'border-purple bg-purple-soft' : 'border-line',
      )}
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        {icon}
        <span>{title}</span>
        {badge && <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs font-medium">{badge}</span>}
      </div>
      {children}

      {part.status === 'pending' && onDecide && decision === undefined ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onDecide(true)}>
            <Check size={ICON_SIZE.button} />
            {CHAT_COPY.confirm}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onDecide(false)}>
            <X size={ICON_SIZE.button} />
            {CHAT_COPY.decline}
          </Button>
        </div>
      ) : (
        <p className={cn('text-xs font-medium', done ? 'text-green' : 'text-fg-subtle')}>
          {decision === undefined ? CHAT_COPY.toolStatus[part.status] : decision ? CHAT_COPY.decisionYes : CHAT_COPY.decisionNo}
        </p>
      )}
    </div>
  );
}
