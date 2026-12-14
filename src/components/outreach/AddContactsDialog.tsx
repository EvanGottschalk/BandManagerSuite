'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { CONTACT_TYPES } from '@config/contacts';
import { ADD_CONTACTS_COPY, CAMPAIGN_COPY, FORM_COPY } from '@config/copy';
import {
  ADD_CONTACTS_SEARCH_LIMIT,
  CONTACT_SEARCH_DEBOUNCE_MS,
  CONTACTS_PARAMS,
  DIRECT_CONTACTS_ROUTE,
  OUTREACH_LIMITS,
} from '@config/outreach';
import type { ContactType } from '@/generated/prisma/enums';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import { cn } from '@/lib/cn';
import { addToCampaignAction, searchContactsAction, type ContactPick } from '@/server/outreach/actions';

const typeLabel = (id: string) => CONTACT_TYPES.find((t) => t.id === id)?.label ?? id;

/** Search contacts and add the picked ones to a campaign. */
export function AddContactsDialog({ bandId, campaignId, onClose }: { bandId: string; campaignId: string; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<ContactType | ''>('');
  const [results, setResults] = useState<{ items: ContactPick[]; more: boolean } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [adding, startAdd] = useTransition();
  const [version, setVersion] = useState(0); // Searches again after adding

  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        startSearch(async () => {
          const result = await searchContactsAction(bandId, { query: query.trim(), type: type || null, campaignId });
          if (result.ok) setResults({ items: result.items, more: result.more });
          else setError(result.error);
        }),
      CONTACT_SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [bandId, campaignId, query, type, version]);

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < OUTREACH_LIMITS.addToCampaignMax) next.add(id);
      return next;
    });
  }

  function add() {
    setError(null);
    startAdd(async () => {
      const result = await addToCampaignAction(bandId, campaignId, { ids: [...picked] });
      if (!result.ok) return setError(result.error);
      setDone(ADD_CONTACTS_COPY.added(result.added, result.skipped));
      setPicked(new Set());
      setVersion((v) => v + 1);
    });
  }

  const items = results?.items ?? [];
  const noneAtAll = results !== null && items.length === 0 && !query && !type;

  return (
    <Modal open wide onOpenChange={(open) => !open && onClose()} title={ADD_CONTACTS_COPY.title} description={ADD_CONTACTS_COPY.description}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <TextField
            label={ADD_CONTACTS_COPY.searchLabel}
            hideLabel
            type="search"
            autoFocus
            placeholder={ADD_CONTACTS_COPY.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <SelectField
            label={ADD_CONTACTS_COPY.typeLabel}
            hideLabel
            options={[{ value: '', label: ADD_CONTACTS_COPY.allTypes }, ...CONTACT_TYPES.map((t) => ({ value: t.id, label: t.label }))]}
            value={type}
            onChange={(e) => setType(e.target.value as ContactType | '')}
          />
        </div>

        <div className="max-h-[50dvh] min-h-40 overflow-y-auto rounded-control border border-line" aria-busy={searching || undefined}>
          {results === null ? (
            <ThreeDotLoader className="py-8" />
          ) : noneAtAll ? (
            <p className="p-6 text-center text-sm text-fg-muted">{ADD_CONTACTS_COPY.noContactsYet}</p>
          ) : items.length === 0 ? (
            <p className="p-6 text-center text-sm text-fg-muted">{ADD_CONTACTS_COPY.noResults}</p>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((c) => (
                <li key={c.id}>
                  <label className={cn('flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-surface-hover', c.optedOut && 'opacity-60')}>
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 cursor-pointer accent-purple"
                      checked={picked.has(c.id)}
                      onChange={() => toggle(c.id)}
                      disabled={c.optedOut}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.name}</span>
                      <span className="block truncate text-xs text-fg-muted">
                        {[typeLabel(c.type), c.organization, c.location].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {c.optedOut ? (
                      <span className="text-xs text-fg-subtle">{CAMPAIGN_COPY.optedOut}</span>
                    ) : (
                      !c.hasEmail && <span className="text-xs text-fg-subtle">{CAMPAIGN_COPY.noEmail}</span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        {results?.more && <p className="text-xs text-fg-subtle">{ADD_CONTACTS_COPY.more(ADD_CONTACTS_SEARCH_LIMIT)}</p>}
        {error && <Notice tone="danger">{error}</Notice>}
        {done && <Notice tone="success">{done}</Notice>}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href={`${DIRECT_CONTACTS_ROUTE}?${CONTACTS_PARAMS.new}=1`} className={buttonClasses('ghost', 'sm', 'self-start')}>
            {ADD_CONTACTS_COPY.newContact}
          </Link>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
            {picked.size > 0 && <span className="text-sm text-fg-muted">{ADD_CONTACTS_COPY.selected(picked.size)}</span>}
            <Button variant="ghost" onClick={onClose}>
              {FORM_COPY.close}
            </Button>
            <Button onClick={add} disabled={picked.size === 0 || adding}>
              {adding ? <ThreeDotLoader className="text-on-purple" label={ADD_CONTACTS_COPY.adding} /> : ADD_CONTACTS_COPY.add(picked.size)}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
