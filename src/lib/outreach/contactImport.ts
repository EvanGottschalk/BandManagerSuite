import { z } from 'zod';
import { CONTACT_LIMITS, CONTACT_TYPES } from '@config/contacts';
import {
  CONTACT_IMPORT_FIELDS,
  CONTACT_TYPE_ALIASES,
  LIST_SEPARATOR,
  OUTREACH_LIMITS,
  type ContactImportField,
} from '@config/outreach';
import type { ContactType } from '@/generated/prisma/enums';
import { headerKey, type CsvTable } from '@/lib/music/csv';
import { isAllowedUrl } from '@/lib/profile/links';
import { normalizeEmail, splitList } from './outreach';

// Contact CSV import: match columns, read each row into a contact, and say why rows are skipped.
// Pure, so the wizard's preview and the server import agree.

export type ContactMapping = Partial<Record<ContactImportField, string>>;

/** Picks a column for each field from the headers (by alias). */
export function detectContactMapping(headers: readonly string[]): ContactMapping {
  const mapping: ContactMapping = {};
  const used = new Set<string>();
  for (const field of CONTACT_IMPORT_FIELDS) {
    const aliases = field.aliases.map(headerKey);
    const header = headers.find((h) => !used.has(h) && aliases.includes(headerKey(h)));
    if (header) {
      mapping[field.id] = header;
      used.add(header);
    }
  }
  return mapping;
}

/** A contact type from free text ("Music journalist" → press), else the fallback. */
export function resolveContactType(raw: string, fallback: ContactType): ContactType {
  const text = raw.trim().toLowerCase();
  if (!text) return fallback;
  const exact = CONTACT_TYPES.find((t) => t.id === text || t.label.toLowerCase() === text);
  if (exact) return exact.id;
  // Whole words only (so "pr" doesn't match "promoter"); a plural "s" is allowed.
  const padded = ` ${text.replace(/[^a-z&]+/g, ' ').trim()} `;
  for (const [type, words] of Object.entries(CONTACT_TYPE_ALIASES)) {
    if (words.some((w) => padded.includes(` ${w} `) || padded.includes(` ${w}s `))) return type as ContactType;
  }
  return fallback;
}

export type ContactDraft = {
  type: ContactType;
  name: string;
  email: string | null;
  organization: string | null;
  location: string | null;
  genres: string[];
  tags: string[];
  website: string | null;
  phone: string | null;
  notes: string | null;
};

export type ContactSkipReason = 'noName' | 'badEmail' | 'duplicate';
export type ContactImportResult = {
  contacts: ContactDraft[];
  skipped: { row: number; reason: ContactSkipReason }[]; // row: 1-based, after the header
};

const isEmail = (v: string) => z.email().safeParse(v).success;
const cut = (v: string, max: number) => v.trim().slice(0, max).trim() || null;

/**
 * Reads rows into contacts. A row needs a name (or an outlet, used as the name). Emails must be
 * valid, and an email already in the band's contacts (or earlier in the file) is a duplicate.
 * Bad websites are dropped; long text is cut to the limits.
 */
export function normalizeContactRows(
  table: CsvTable,
  mapping: ContactMapping,
  options: { defaultType: ContactType; existingEmails: ReadonlySet<string> },
): ContactImportResult {
  const index = Object.fromEntries(
    Object.entries(mapping).map(([field, header]) => [field, header ? table.headers.indexOf(header) : -1]),
  ) as Partial<Record<ContactImportField, number>>;
  const cell = (row: string[], field: ContactImportField) => {
    const i = index[field];
    return i === undefined || i < 0 ? '' : (row[i] ?? '').trim();
  };

  const seen = new Set(options.existingEmails);
  const contacts: ContactDraft[] = [];
  const skipped: ContactImportResult['skipped'] = [];
  table.rows.forEach((row, i) => {
    const rowNumber = i + 1;
    const organization = cut(cell(row, 'organization'), CONTACT_LIMITS.organizationMaxLength);
    const name = cut(cell(row, 'name'), CONTACT_LIMITS.nameMaxLength) ?? organization;
    if (!name) {
      skipped.push({ row: rowNumber, reason: 'noName' });
      return;
    }
    const rawEmail = cell(row, 'email');
    let email: string | null = null;
    if (rawEmail) {
      if (rawEmail.length > CONTACT_LIMITS.emailMaxLength || !isEmail(rawEmail)) {
        skipped.push({ row: rowNumber, reason: 'badEmail' });
        return;
      }
      email = rawEmail;
      const key = normalizeEmail(rawEmail);
      if (seen.has(key)) {
        skipped.push({ row: rowNumber, reason: 'duplicate' });
        return;
      }
      seen.add(key);
    }
    const website = cut(cell(row, 'website'), CONTACT_LIMITS.websiteMaxLength);
    contacts.push({
      type: resolveContactType(cell(row, 'type'), options.defaultType),
      name,
      email,
      organization: name === organization && !cell(row, 'name') ? null : organization,
      location: cut(cell(row, 'location'), OUTREACH_LIMITS.locationMaxLength),
      genres: splitList(cell(row, 'genres'), LIST_SEPARATOR, OUTREACH_LIMITS.genresMax, OUTREACH_LIMITS.tagMaxLength),
      tags: splitList(cell(row, 'tags'), LIST_SEPARATOR, OUTREACH_LIMITS.tagsMax, OUTREACH_LIMITS.tagMaxLength),
      website: website && isAllowedUrl(website) ? website : null,
      phone: cut(cell(row, 'phone'), CONTACT_LIMITS.phoneMaxLength),
      notes: cut(cell(row, 'notes'), CONTACT_LIMITS.notesMaxLength),
    });
  });
  return { contacts, skipped };
}
