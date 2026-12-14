import type { GigStatus } from '@/generated/prisma/enums';
import { TONE_DOT, ToneChip } from '@/components/ui/ToneChip';
import { statusInfo } from '@/lib/gigs/gigs';

export const statusDotClass = (status: GigStatus) => TONE_DOT[statusInfo(status).tone];

export function GigStatusChip({ status, className }: { status: GigStatus; className?: string }) {
  const info = statusInfo(status);
  return <ToneChip tone={info.tone} label={info.label} hint={info.hint} className={className} />;
}
