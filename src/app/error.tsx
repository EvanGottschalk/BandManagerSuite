'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { ERROR_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { CenteredFrame } from '@/components/brand/CenteredFrame';
import { Button, buttonClasses } from '@/components/ui/Button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <CenteredFrame>
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight italic">{ERROR_COPY.title}</h1>
        <p className="text-fg-muted">{ERROR_COPY.message}</p>
        <div className="flex gap-3">
          <Button onClick={reset}>{ERROR_COPY.retry}</Button>
          <Link href={DEFAULT_ROUTE} className={buttonClasses('ghost')}>
            {ERROR_COPY.home}
          </Link>
        </div>
      </div>
    </CenteredFrame>
  );
}
