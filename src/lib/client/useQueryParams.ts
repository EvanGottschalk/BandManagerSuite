'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

/**
 * Updates query parameters on the current page (filters, periods) without scrolling.
 * `reset` lists parameters to drop along with the change (e.g. the page number).
 */
export function useQueryParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  function setParams(changes: Record<string, string | null>, reset: readonly string[] = []) {
    const next = new URLSearchParams(searchParams.toString());
    for (const key of reset) next.delete(key);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  return { setParams, pending, pathname };
}
