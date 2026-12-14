import type { OutreachStage } from '@/generated/prisma/enums';
import { ToneChip } from '@/components/ui/ToneChip';
import { stageInfo } from '@/lib/outreach/outreach';

export function StageChip({ stage, className }: { stage: OutreachStage; className?: string }) {
  const info = stageInfo(stage);
  return <ToneChip tone={info.tone} label={info.label} hint={info.hint} className={className} />;
}
