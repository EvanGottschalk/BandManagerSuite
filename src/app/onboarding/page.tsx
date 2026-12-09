import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ONBOARDING_NEW_BAND_PARAM } from '@config/auth';
import { ONBOARDING_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { CenteredFrame } from '@/components/brand/CenteredFrame';
import { CreateBandForm } from '@/components/onboarding/CreateBandForm';
import { Card } from '@/components/ui/Card';
import { requireUser } from '@/server/auth/session';
import { prisma } from '@/server/db/client';

export const metadata: Metadata = { title: ONBOARDING_COPY.title };

/**
 * First sign-in: create a band. Users who already have one are sent into the app,
 * unless they came from the band switcher's "Create a band" (?new=1).
 */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const wantsNewBand = (await searchParams)[ONBOARDING_NEW_BAND_PARAM] !== undefined;
  const hasBand = (await prisma.membership.count({ where: { userId: user.id } })) > 0;
  if (hasBand && !wantsNewBand) redirect(DEFAULT_ROUTE);

  return (
    <CenteredFrame>
      <Card className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight italic">
            {hasBand ? ONBOARDING_COPY.newBandTitle : ONBOARDING_COPY.title}
          </h1>
          <p className="mt-1 text-sm text-fg-muted">{ONBOARDING_COPY.subtitle}</p>
        </div>
        <CreateBandForm cancelHref={hasBand ? DEFAULT_ROUTE : undefined} />
      </Card>
    </CenteredFrame>
  );
}
