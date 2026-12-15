'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { INVITE_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { acceptInviteAction } from '@/server/settings/actions';

/** Joins the band from an invite link (or opens it, for someone already in it). */
export function JoinBandButton({ token, label }: { token: string; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function join() {
    setError(null);
    startTransition(async () => {
      const result = await acceptInviteAction(token);
      if (result.ok) router.push(DEFAULT_ROUTE);
      else setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Notice tone="danger">{error}</Notice>}
      <Button size="lg" className="w-full" onClick={join} disabled={pending}>
        {pending ? INVITE_COPY.joining : label}
      </Button>
    </div>
  );
}
