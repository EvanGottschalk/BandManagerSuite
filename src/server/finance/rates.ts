import { EXCHANGE_RATE_API } from '@config/finance';

// Exchange rates from Frankfurter (central-bank reference rates, no key needed).
// Only currency codes and a date are sent. Historical rates don't change, so responses are cached.

const CODE = /^[A-Z]{3}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** How many units of `to` one unit of `from` was worth on `date` (YYYY-MM-DD). Null if unknown. */
export async function getExchangeRate(from: string, to: string, date: string): Promise<number | null> {
  if (from === to) return 1;
  if (!CODE.test(from) || !CODE.test(to) || !DAY.test(date)) return null;
  const url = `${EXCHANGE_RATE_API.baseUrl}/${from.toLowerCase()}/${to.toLowerCase()}?date=${date}`;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(EXCHANGE_RATE_API.timeoutMs),
      next: { revalidate: EXCHANGE_RATE_API.cacheSeconds },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { rate?: unknown };
    return typeof body.rate === 'number' && Number.isFinite(body.rate) && body.rate > 0 ? body.rate : null;
  } catch (error) {
    console.warn('[finance] exchange rate lookup failed', from, to, date, error instanceof Error ? error.message : error);
    return null;
  }
}

/** Looks up several (currency, date) pairs at once; the map key is `${currency}|${date}`. */
export async function getExchangeRates(
  pairs: readonly { currency: string; date: string }[],
  to: string,
): Promise<Map<string, number | null>> {
  const unique = [...new Map(pairs.map((p) => [`${p.currency}|${p.date}`, p])).values()];
  const results = await Promise.all(unique.map(async (p) => [`${p.currency}|${p.date}`, await getExchangeRate(p.currency, to, p.date)] as const));
  return new Map(results);
}
