import { CONTACT_TYPES } from '@config/contacts';
import { CONTACTS_PARAMS, OUTREACH_LIMITS } from '@config/outreach';
import { ContactsView } from '@/components/outreach/ContactsView';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { contactFacets, listCampaignOptions, listOutreachContacts, type ContactFilters } from '@/server/outreach/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const text = (v: string | string[] | undefined, max: number) => one(v)?.trim().slice(0, max) || null;

/** Direct Promotion → Contacts. */
export default async function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const filters: ContactFilters = {
    query: text(params[CONTACTS_PARAMS.query], OUTREACH_LIMITS.searchMaxLength),
    type: CONTACT_TYPES.find((t) => t.id === one(params[CONTACTS_PARAMS.type]))?.id ?? null,
    genre: text(params[CONTACTS_PARAMS.genre], OUTREACH_LIMITS.tagMaxLength),
    location: text(params[CONTACTS_PARAMS.location], OUTREACH_LIMITS.locationMaxLength),
    tag: text(params[CONTACTS_PARAMS.tag], OUTREACH_LIMITS.tagMaxLength),
  };
  const page = Math.max(1, Number.parseInt(one(params[CONTACTS_PARAMS.page]) ?? '1', 10) || 1);

  const [list, facets, campaigns] = await Promise.all([
    listOutreachContacts(band.id, filters, page),
    contactFacets(band.id),
    readOnly ? Promise.resolve([]) : listCampaignOptions(band.id),
  ]);

  return (
    <ContactsView
      key={band.id}
      bandId={band.id}
      readOnly={readOnly}
      contacts={list.items}
      count={list.count}
      page={list.page}
      pages={list.pages}
      total={facets.total}
      filters={filters}
      facets={{ genres: facets.genres, tags: facets.tags }}
      campaigns={campaigns}
      openNew={one(params[CONTACTS_PARAMS.new]) === '1'}
    />
  );
}
