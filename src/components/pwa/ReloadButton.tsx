'use client';

import { Button } from '@/components/ui/Button';

/** Reloads the page (the offline page's "Try again"). */
export function ReloadButton({ label }: { label: string }) {
  return <Button onClick={() => window.location.reload()}>{label}</Button>;
}
