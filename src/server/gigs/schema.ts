import { z } from 'zod';
import { CONTACT_LIMITS, CONTACT_TYPES } from '@config/contacts';
import { VALIDATION_COPY } from '@config/copy';
import { CURRENCIES } from '@config/finance';
import {
  BOOKING_PITCH,
  GIG_BILLINGS,
  GIG_DEAL_TYPES,
  GIG_LIMITS,
  GIG_STATUSES,
  GIG_TIME_PATTERN,
  NEW_VENUE_OPTION,
  VENUE_LIMITS,
} from '@config/gigs';
import type { ContactType, GigBilling, GigDealType, GigStatus } from '@/generated/prisma/enums';
import { isAllowedUrl } from '@/lib/profile/links';
import { parseMoneyInput } from '@/server/finance/schema';
import { optionalText } from '@/server/forms';

const statuses = GIG_STATUSES.map((s) => s.id) as [GigStatus, ...GigStatus[]];
const billings = GIG_BILLINGS.map((b) => b.id) as [GigBilling, ...GigBilling[]];
const dealTypes = GIG_DEAL_TYPES.map((d) => d.id) as [GigDealType, ...GigDealType[]];
const contactTypes = CONTACT_TYPES.map((c) => c.id) as [ContactType, ...ContactType[]];
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const gigStatusSchema = z.enum(statuses);

/** A YYYY-MM-DD that is a real day. */
export const daySchema = z
  .string()
  .trim()
  .refine((v) => DAY_PATTERN.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v, VALIDATION_COPY.invalidDate);

/** Optional whole number from 0 to `max` ('' → null). */
const optionalCount = (max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/,/g, ''))
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= max), VALIDATION_COPY.invalidNumber)
    .transform((v) => (v === '' ? null : Number(v)));

/** Optional amount of money from 0 to `max`, rounded to cents ('' → null). */
const optionalMoney = (max: number) =>
  z
    .string()
    .trim()
    .refine((v) => {
      if (v === '') return true;
      const n = parseMoneyInput(v);
      return Number.isFinite(n) && n >= 0 && n <= max;
    }, VALIDATION_COPY.invalidNumber)
    .transform((v) => (v === '' ? null : Math.round(parseMoneyInput(v) * 100) / 100));

/** Optional HH:MM ('' → null). */
const optionalTime = z
  .string()
  .trim()
  .refine((v) => v === '' || GIG_TIME_PATTERN.test(v), VALIDATION_COPY.invalidTime)
  .transform((v) => v || null);

const optionalUrl = (max: number) =>
  z
    .string()
    .trim()
    .max(max, VALIDATION_COPY.tooLong)
    .refine((v) => !v || isAllowedUrl(v), VALIDATION_COPY.invalidUrl)
    .transform((v) => v || null);

const optionalEmail = z
  .string()
  .trim()
  .max(CONTACT_LIMITS.emailMaxLength, VALIDATION_COPY.tooLong)
  .refine((v) => !v || z.email().safeParse(v).success, VALIDATION_COPY.invalidEmail)
  .transform((v) => v || null);

export const gigFormSchema = z
  .object({
    title: optionalText(GIG_LIMITS.titleMaxLength),
    date: daySchema,
    status: z.enum(statuses),
    billing: z.enum(billings),
    venueId: z.string().trim(),
    newVenueName: optionalText(VENUE_LIMITS.nameMaxLength),
    newVenueCity: optionalText(VENUE_LIMITS.cityMaxLength),
    bookingContactId: z.string().trim().transform((v) => v || null),
    loadIn: optionalTime,
    doors: optionalTime,
    setTime: optionalTime,
    setLengthMin: optionalCount(GIG_LIMITS.setLengthMaxMin),
    dealType: z.enum(dealTypes),
    fee: optionalMoney(GIG_LIMITS.feeMax),
    dealPercent: optionalCount(100),
    ticketPrice: optionalMoney(GIG_LIMITS.ticketPriceMax),
    currency: z.enum(CURRENCIES),
    capacity: optionalCount(GIG_LIMITS.capacityMax),
    ticketsSold: optionalCount(GIG_LIMITS.ticketsMax),
    notes: optionalText(GIG_LIMITS.notesMaxLength),
  })
  .refine((v) => v.venueId !== NEW_VENUE_OPTION || v.newVenueName, {
    message: VALIDATION_COPY.venueNameRequired,
    path: ['newVenueName'],
  })
  .transform((v) => {
    // Keep only the deal fields that apply to the deal type.
    const deal = GIG_DEAL_TYPES.find((d) => d.id === v.dealType)!;
    return {
      ...v,
      venueId: v.venueId && v.venueId !== NEW_VENUE_OPTION ? v.venueId : null,
      newVenue: v.venueId === NEW_VENUE_OPTION ? { name: v.newVenueName!, city: v.newVenueCity } : null,
      fee: deal.fee ? v.fee : null,
      dealPercent: deal.percent ? v.dealPercent : null,
    };
  });

export type GigInput = z.infer<typeof gigFormSchema>;

export const GIG_FORM_FIELDS = [
  'title',
  'date',
  'status',
  'billing',
  'venueId',
  'newVenueName',
  'newVenueCity',
  'bookingContactId',
  'loadIn',
  'doors',
  'setTime',
  'setLengthMin',
  'dealType',
  'fee',
  'dealPercent',
  'ticketPrice',
  'currency',
  'capacity',
  'ticketsSold',
  'notes',
] as const;
export type GigFormField = (typeof GIG_FORM_FIELDS)[number];

export type GigFormState = {
  fieldErrors?: Partial<Record<GigFormField, string>>;
  formError?: string;
  values?: Record<GigFormField, string>;
  savedAt?: number;
  gigId?: string; // Set after creating, so the form can open the new gig
};

export const venueFormSchema = z.object({
  name: z.string().trim().min(1, VALIDATION_COPY.venueNameRequired).max(VENUE_LIMITS.nameMaxLength, VALIDATION_COPY.tooLong),
  city: optionalText(VENUE_LIMITS.cityMaxLength),
  region: optionalText(VENUE_LIMITS.regionMaxLength),
  country: optionalText(VENUE_LIMITS.countryMaxLength),
  capacity: optionalCount(GIG_LIMITS.capacityMax),
  address: optionalText(VENUE_LIMITS.addressMaxLength),
  website: optionalUrl(VENUE_LIMITS.websiteMaxLength),
  notes: optionalText(VENUE_LIMITS.notesMaxLength),
});

export type VenueInput = z.infer<typeof venueFormSchema>;
export const VENUE_FORM_FIELDS = ['name', 'city', 'region', 'country', 'capacity', 'address', 'website', 'notes'] as const;
export type VenueFormField = (typeof VENUE_FORM_FIELDS)[number];

export type VenueFormState = {
  fieldErrors?: Partial<Record<VenueFormField, string>>;
  formError?: string;
  values?: Record<VenueFormField, string>;
  savedAt?: number;
  venueId?: string;
};

export const contactFormSchema = z.object({
  type: z.enum(contactTypes),
  name: z.string().trim().min(1, VALIDATION_COPY.contactNameRequired).max(CONTACT_LIMITS.nameMaxLength, VALIDATION_COPY.tooLong),
  organization: optionalText(CONTACT_LIMITS.organizationMaxLength),
  email: optionalEmail,
  phone: optionalText(CONTACT_LIMITS.phoneMaxLength),
  website: optionalUrl(CONTACT_LIMITS.websiteMaxLength),
  notes: optionalText(CONTACT_LIMITS.notesMaxLength),
});

export type ContactInput = z.infer<typeof contactFormSchema>;
export const CONTACT_FORM_FIELDS = ['type', 'name', 'organization', 'email', 'phone', 'website', 'notes'] as const;
export type ContactFormField = (typeof CONTACT_FORM_FIELDS)[number];

export type ContactFormState = {
  fieldErrors?: Partial<Record<ContactFormField, string>>;
  formError?: string;
  values?: Record<ContactFormField, string>;
  savedAt?: number;
};

export const pitchRequestSchema = z.object({
  venueId: z.string().trim().min(1),
  gigId: z.string().trim().nullable(),
  contactId: z.string().trim().nullable(),
  notes: z.string().trim().max(BOOKING_PITCH.notesMaxLength, VALIDATION_COPY.tooLong),
});
