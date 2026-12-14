import {
  FINANCE_RANGES,
  LEDGER_DEFAULT_RANGE,
  LEDGER_PAGE_SIZE,
  LEDGER_PARAMS,
  LEDGER_SEARCH_MAX_CHARS,
  TRANSACTION_CATEGORIES,
  TRANSACTION_KINDS,
} from '@config/finance';
import { LedgerView } from '@/components/finance/LedgerView';
import { monthStart, rangeMonths } from '@/lib/finance/summary';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { firstTransactionDate, listReleaseOptions, listTransactions } from '@/server/finance/queries';
import { listGigOptions } from '@/server/gigs/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Costs & Revenue → Ledger: every expense and revenue entry, filtered and paged. */
export default async function LedgerPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();

  const kind = TRANSACTION_KINDS.find((k) => k.id === one(params[LEDGER_PARAMS.kind]))?.id ?? null;
  const categoryParam = one(params[LEDGER_PARAMS.category]);
  const category = kind && TRANSACTION_CATEGORIES[kind].some((c) => c.id === categoryParam) ? categoryParam! : null;
  const rangeId = FINANCE_RANGES.find((r) => r.id === one(params[LEDGER_PARAMS.range]))?.id ?? LEDGER_DEFAULT_RANGE;
  const query = (one(params[LEDGER_PARAMS.query]) ?? '').trim().slice(0, LEDGER_SEARCH_MAX_CHARS);
  const pageParam = Number(one(params[LEDGER_PARAMS.page]) ?? '1');

  const gigParam = one(params[LEDGER_PARAMS.gig]) ?? null;
  const [releases, first, gigs] = await Promise.all([
    listReleaseOptions(band.id),
    firstTransactionDate(band.id),
    listGigOptions(band.id, gigParam),
  ]);
  const releaseParam = one(params[LEDGER_PARAMS.release]);
  const releaseId = releases.some((r) => r.id === releaseParam) ? releaseParam! : null;
  const gigId = gigs.some((g) => g.value === gigParam) ? gigParam : null;
  const since = rangeId === 'all' ? null : monthStart(rangeMonths(rangeId, first));

  const requested = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const filters = { kind, category, releaseId, gigId, since, query: query || null };
  let result = await listTransactions(band.id, filters, requested);
  const pages = Math.max(1, Math.ceil(result.count / LEDGER_PAGE_SIZE));
  const page = Math.min(requested, pages);
  if (page !== requested) result = await listTransactions(band.id, filters, page);

  return (
    <LedgerView
      key={band.id}
      bandId={band.id}
      readOnly={!roleAtLeast(activeMembership.role, 'member')}
      hasAny={first !== null}
      items={result.items}
      count={result.count}
      totals={result.totals}
      page={page}
      pages={pages}
      filters={{ kind, category, releaseId, gigId, rangeId, query }}
      releaseOptions={releases.map((r) => ({ value: r.id, label: r.title }))}
      gigOptions={gigs}
    />
  );
}
