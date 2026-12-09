import { Mail } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AUTH_ROUTES } from '@config/auth';
import { CHECK_EMAIL_COPY } from '@config/copy';
import { CenteredFrame } from '@/components/brand/CenteredFrame';
import { buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = { title: CHECK_EMAIL_COPY.title };

export default function CheckEmailPage() {
  return (
    <CenteredFrame>
      <Card>
        <EmptyState
          icon={Mail}
          title={CHECK_EMAIL_COPY.title}
          actions={
            <Link href={AUTH_ROUTES.signIn} className={buttonClasses('ghost')}>
              {CHECK_EMAIL_COPY.back}
            </Link>
          }
        >
          {CHECK_EMAIL_COPY.body}
        </EmptyState>
      </Card>
    </CenteredFrame>
  );
}
