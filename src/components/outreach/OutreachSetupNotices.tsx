import Link from 'next/link';
import { OUTREACH_COPY } from '@config/copy';
import { buttonClasses } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { getNavSection } from '@/lib/navigation';

const PROFILE_HREF = getNavSection('profile').href;

/** What's missing before emails can be sent from the app (sending off; no reply-to address). */
export function OutreachSetupNotices({ emailOn, replyToSet }: { emailOn: boolean; replyToSet: boolean }) {
  if (emailOn && replyToSet) return null;
  return (
    <div className="flex flex-col gap-3">
      {!emailOn && <Notice tone="info">{OUTREACH_COPY.emailOff}</Notice>}
      {emailOn && !replyToSet && (
        <Notice tone="info" className="flex flex-wrap items-center justify-between gap-2">
          <span>{OUTREACH_COPY.noReplyTo}</span>
          <Link href={PROFILE_HREF} className={buttonClasses('secondary', 'sm')}>
            {OUTREACH_COPY.addReplyTo}
          </Link>
        </Notice>
      )}
    </div>
  );
}
