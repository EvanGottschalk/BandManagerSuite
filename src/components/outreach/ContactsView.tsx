'use client';

import { ChevronLeft, ChevronRight, FileUp, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { CONTACT_TYPES } from '@config/contacts';
import { OUTREACH_CONTACTS_COPY as COPY, OUTREACH_COPY } from '@config/copy';
import {
  CAMPAIGN_ROUTE_PREFIX,
  CONTACT_IMPORT_ROUTE,
  CONTACT_SEARCH_DEBOUNCE_MS,
  CONTACTS_PARAMS,
  DIRECT_CONTACTS_ROUTE,
  OUTREACH_LIMITS,
} from '@config/outreach';
import { ICON_SIZE } from '@config/ui_config';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Notice } from '@/components/ui/Notice';
import { SelectField, type SelectOption } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { useQueryParams } from '@/lib/client/useQueryParams';
import { cn } from '@/lib/cn';
import { addToCampaignAction } from '@/server/outreach/actions';
import type { ContactFilters, OutreachContactView } from '@/server/outreach/queries';
import { OutreachContactDialog, type ContactDialogTarget } from './OutreachContactDialog';

const typeLabel = (id: string) => CONTACT_TYPES.find((t) => t.id === id)?.label ?? id;
const EMPTY = new Set<string>(); // Never changed: updates always copy
const FILTER_KEYS = [CONTACTS_PARAMS.query, CONTACTS_PARAMS.type, CONTACTS_PARAMS.genre, CONTACTS_PARAMS.location, CONTACTS_PARAMS.tag];

/** Direct Promotion → Contacts: filter, browse, select, and add people to a campaign. */
export function ContactsView({
  bandId,
  readOnly,
  contacts,
  count,
  page,
  pages,
  total,
  filters,
  facets,
  campaigns,
  openNew,
}: {
  bandId: string;
  readOnly: boolean;
  contacts: OutreachContactView[];
  count: number; // Matching the filters
  page: number;
  pages: number;
  total: number; // All of the band's contacts
  filters: ContactFilters;
  facets: { genres: string[]; tags: string[] };
  campaigns: SelectOption[];
  openNew: boolean;
}) {
  const { setParams, pending } = useQueryParams();
  const [dialog, setDialog] = useState<ContactDialogTarget>(openNew && !readOnly ? { contact: null } : null);
  const [query, setQuery] = useState(filters.query ?? '');
  const [location, setLocation] = useState(filters.location ?? '');
  // The selection belongs to one set of filters: new filters start an empty selection.
  const filterKey = JSON.stringify(filters);
  const [selection, setSelection] = useState({ key: filterKey, ids: new Set<string>(), all: false });
  const current = selection.key === filterKey;
  const selected = current ? selection.ids : EMPTY;
  const allMatching = current && selection.all;
  const setSelected = (update: (prev: Set<string>) => Set<string>) =>
    setSelection((s) => ({ key: filterKey, ids: update(s.key === filterKey ? s.ids : EMPTY), all: false }));
  const setAllMatching = (all: boolean) => setSelection((s) => ({ key: filterKey, ids: s.key === filterKey ? s.ids : EMPTY, all }));
  const [added, setAdded] = useState<{ text: string; campaignId: string } | null>(null);
  const anyFilter = Boolean(filters.query || filters.type || filters.genre || filters.location || filters.tag);

  const close = useCallback(() => {
    setDialog(null);
    if (openNew) setParams({ [CONTACTS_PARAMS.new]: null });
  }, [openNew, setParams]);

  // Typing filters the list after a short pause; a filter change starts over at page 1.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (query.trim() === (filters.query ?? '') && location.trim() === (filters.location ?? '')) return;
      setParams({ [CONTACTS_PARAMS.query]: query.trim() || null, [CONTACTS_PARAMS.location]: location.trim() || null }, [CONTACTS_PARAMS.page]);
    }, CONTACT_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on typing only
  }, [query, location]);

  const setFilter = (key: string, value: string) => setParams({ [key]: value || null }, [CONTACTS_PARAMS.page]);
  const pageIds = contacts.map((c) => c.id);
  const pageAllSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const selectedCount = allMatching ? count : selected.size;

  function togglePage() {
    setAllMatching(false);
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (pageAllSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function toggle(id: string) {
    setAllMatching(false);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-fg-muted">{COPY.count(anyFilter ? count : total)}</p>
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <Link href={CONTACT_IMPORT_ROUTE} className={buttonClasses('secondary')}>
            <FileUp size={ICON_SIZE.button} />
            {COPY.importCsv}
          </Link>
          <Button onClick={() => setDialog({ contact: null })}>
            <Plus size={ICON_SIZE.button} />
            {COPY.addContact}
          </Button>
        </div>
      )}
    </div>
  );

  if (total === 0) {
    return (
      <div className="flex flex-col gap-6">
        <Card>
          <EmptyState
            icon={Users}
            title={COPY.emptyTitle}
            actions={
              !readOnly && (
                <>
                  <Button onClick={() => setDialog({ contact: null })}>
                    <Plus size={ICON_SIZE.button} />
                    {COPY.addContact}
                  </Button>
                  <Link href={CONTACT_IMPORT_ROUTE} className={buttonClasses('secondary')}>
                    <FileUp size={ICON_SIZE.button} />
                    {COPY.importCsv}
                  </Link>
                </>
              )
            }
          >
            <p>{COPY.emptyBody}</p>
          </EmptyState>
        </Card>
        <OutreachContactDialog bandId={bandId} target={dialog} onClose={close} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" aria-busy={pending || undefined}>
      {header}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
        <TextField
          type="search"
          label={COPY.searchLabel}
          hideLabel
          placeholder={COPY.searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <SelectField
          label={COPY.typeLabel}
          hideLabel
          options={[{ value: '', label: COPY.allTypes }, ...CONTACT_TYPES.map((t) => ({ value: t.id, label: t.label }))]}
          value={filters.type ?? ''}
          onChange={(e) => setFilter(CONTACTS_PARAMS.type, e.target.value)}
        />
        <SelectField
          label={COPY.genreLabel}
          hideLabel
          options={[{ value: '', label: COPY.allGenres }, ...facets.genres.map((g) => ({ value: g, label: g }))]}
          value={filters.genre ?? ''}
          onChange={(e) => setFilter(CONTACTS_PARAMS.genre, e.target.value)}
          disabled={facets.genres.length === 0}
        />
        <TextField
          label={COPY.locationLabel}
          hideLabel
          placeholder={COPY.locationPlaceholder}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
        <SelectField
          label={COPY.tagLabel}
          hideLabel
          options={[{ value: '', label: COPY.allTags }, ...facets.tags.map((t) => ({ value: t, label: t }))]}
          value={filters.tag ?? ''}
          onChange={(e) => setFilter(CONTACTS_PARAMS.tag, e.target.value)}
          disabled={facets.tags.length === 0}
        />
      </div>
      {anyFilter && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => {
            setQuery('');
            setLocation('');
            setParams({}, [...FILTER_KEYS, CONTACTS_PARAMS.page]);
          }}
        >
          {COPY.clearFilters}
        </Button>
      )}

      {!readOnly && selectedCount > 0 && (
        <SelectionBar
          bandId={bandId}
          campaigns={campaigns}
          count={selectedCount}
          ids={[...selected]}
          filters={allMatching ? filters : null}
          canSelectAll={!allMatching && pageAllSelected && count > pageIds.length}
          total={count}
          onSelectAll={() => setAllMatching(true)}
          onClear={() => {
            setSelected(() => new Set());
          }}
          onAdded={setAdded}
        />
      )}
      {added && (
        <Notice tone="success" className="flex flex-wrap items-center justify-between gap-2">
          <span>{added.text}</span>
          <Link href={`${CAMPAIGN_ROUTE_PREFIX}/${added.campaignId}`} className={buttonClasses('secondary', 'sm')}>
            {COPY.openCampaign}
          </Link>
        </Notice>
      )}

      {contacts.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-fg-muted">{COPY.noMatches}</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          {/* Table from md up, a list below */}
          <table className="hidden w-full text-sm md:table">
            <thead className="border-b border-line text-left text-xs text-fg-subtle">
              <tr>
                {!readOnly && (
                  <th className="w-10 py-3 pl-4">
                    <input
                      type="checkbox"
                      aria-label={COPY.selectPage}
                      className="size-4 cursor-pointer accent-purple"
                      checked={pageAllSelected || allMatching}
                      onChange={togglePage}
                    />
                  </th>
                )}
                <th className="px-4 py-3 font-medium">{COPY.columns.name}</th>
                <th className="px-4 py-3 font-medium">{COPY.columns.type}</th>
                <th className="px-4 py-3 font-medium">{COPY.columns.location}</th>
                <th className="hidden px-4 py-3 font-medium lg:table-cell">{COPY.columns.genres}</th>
                <th className="px-4 py-3 text-right font-medium">{COPY.columns.campaigns}</th>
                <th className="hidden px-4 py-3 font-medium lg:table-cell">{COPY.columns.lastContacted}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {contacts.map((c) => (
                <tr key={c.id} className={cn('hover:bg-surface-hover', c.optedOut && 'text-fg-subtle')}>
                  {!readOnly && (
                    <td className="py-3 pl-4">
                      <input
                        type="checkbox"
                        aria-label={COPY.selectRow(c.name)}
                        className="size-4 cursor-pointer accent-purple"
                        checked={allMatching || selected.has(c.id)}
                        onChange={() => toggle(c.id)}
                      />
                    </td>
                  )}
                  <td className="max-w-64 px-4 py-3">
                    <Link href={`${DIRECT_CONTACTS_ROUTE}/${c.id}`} className="block truncate font-medium hover:underline">
                      {c.name}
                    </Link>
                    <span className="block truncate text-xs text-fg-muted">
                      {[c.organization, c.optedOut ? COPY.optedOut : !c.email ? COPY.noEmail : null].filter(Boolean).join(' · ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-fg-muted">{typeLabel(c.type)}</td>
                  <td className="max-w-40 truncate px-4 py-3 text-fg-muted">{c.location}</td>
                  <td className="hidden max-w-48 truncate px-4 py-3 text-fg-muted lg:table-cell">{c.genres.join(', ')}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.campaigns}</td>
                  <td className="hidden px-4 py-3 text-fg-muted lg:table-cell">
                    {c.lastContactedAt ? <LocalDateTime iso={c.lastContactedAt} /> : COPY.never}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y divide-line md:hidden">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                {!readOnly && (
                  <input
                    type="checkbox"
                    aria-label={COPY.selectRow(c.name)}
                    className="size-4 shrink-0 cursor-pointer accent-purple"
                    checked={allMatching || selected.has(c.id)}
                    onChange={() => toggle(c.id)}
                  />
                )}
                <Link href={`${DIRECT_CONTACTS_ROUTE}/${c.id}`} className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.name}</span>
                  <span className="block truncate text-xs text-fg-muted">
                    {[typeLabel(c.type), c.organization, c.location, c.optedOut ? COPY.optedOut : null].filter(Boolean).join(' · ')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-3" aria-label={COPY.pageOf(page, pages)}>
          <Button
            variant="ghost"
            size="sm"
            disabled={page <= 1 || pending}
            onClick={() => setParams({ [CONTACTS_PARAMS.page]: page - 1 > 1 ? String(page - 1) : null })}
          >
            <ChevronLeft size={ICON_SIZE.button} />
            {COPY.previous}
          </Button>
          <span className="text-sm text-fg-muted">{COPY.pageOf(page, pages)}</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={page >= pages || pending}
            onClick={() => setParams({ [CONTACTS_PARAMS.page]: String(page + 1) })}
          >
            {COPY.next}
            <ChevronRight size={ICON_SIZE.button} />
          </Button>
        </nav>
      )}
      <OutreachContactDialog bandId={bandId} target={dialog} onClose={close} />
    </div>
  );
}

function SelectionBar({
  bandId,
  campaigns,
  count,
  ids,
  filters,
  canSelectAll,
  total,
  onSelectAll,
  onClear,
  onAdded,
}: {
  bandId: string;
  campaigns: SelectOption[];
  count: number;
  ids: string[];
  filters: ContactFilters | null; // Set when "all matching" is selected
  canSelectAll: boolean;
  total: number;
  onSelectAll: () => void;
  onClear: () => void;
  onAdded: (result: { text: string; campaignId: string }) => void;
}) {
  const [campaignId, setCampaignId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const tooMany = count > OUTREACH_LIMITS.addToCampaignMax;

  function add() {
    setError(null);
    startTransition(async () => {
      const r = await addToCampaignAction(bandId, campaignId, filters ? { filters } : { ids });
      if (!r.ok) return setError(r.error);
      onAdded({ text: COPY.added(r.added, r.skipped), campaignId });
      onClear();
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-card border border-purple/40 bg-purple-soft p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="font-medium">{filters ? COPY.allMatching(total) : COPY.selected(count)}</span>
        {canSelectAll && (
          <button type="button" onClick={onSelectAll} className="cursor-pointer text-fg underline-offset-2 hover:underline">
            {COPY.selectAllMatching(total)}
          </button>
        )}
        <button type="button" onClick={onClear} className="cursor-pointer text-fg-muted hover:text-fg">
          {COPY.clearSelection}
        </button>
      </div>
      {campaigns.length === 0 ? (
        <p className="text-sm text-fg-muted">{COPY.noCampaigns}</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <SelectField
            label={COPY.campaignLabel}
            hideLabel
            options={[{ value: '', label: COPY.pickCampaign }, ...campaigns]}
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
            className="min-w-56 flex-1 sm:flex-none"
          />
          <Button onClick={add} disabled={!campaignId || pending || tooMany}>
            {pending ? <ThreeDotLoader className="text-on-purple" label={COPY.addToCampaign} /> : COPY.addToCampaign}
          </Button>
        </div>
      )}
      {tooMany && <p className="text-xs text-fg-muted">{OUTREACH_COPY.tooManyAtOnce(OUTREACH_LIMITS.addToCampaignMax)}</p>}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
