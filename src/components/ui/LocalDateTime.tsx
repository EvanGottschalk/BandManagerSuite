'use client';

import { formatDateTime } from '@/lib/format';

/**
 * A moment in the viewer's time zone. The server renders it in its own zone, so the browser's
 * text may differ: that mismatch is expected and allowed here.
 */
export function LocalDateTime({ iso, format }: { iso: string; format?: (text: string) => string }) {
  const text = formatDateTime(new Date(iso));
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {format ? format(text) : text}
    </time>
  );
}
