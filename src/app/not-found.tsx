import Link from 'next/link';
import { NOT_FOUND_COPY } from '@config/copy';
import { DEFAULT_ROUTE } from '@config/navigation';
import { CenteredFrame } from '@/components/brand/CenteredFrame';
import { buttonClasses } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <CenteredFrame>
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-6xl font-semibold tracking-tight text-purple italic">{NOT_FOUND_COPY.title}</p>
        <p className="text-fg-muted">{NOT_FOUND_COPY.message}</p>
        <Link href={DEFAULT_ROUTE} className={buttonClasses('secondary')}>
          {NOT_FOUND_COPY.cta}
        </Link>
      </div>
    </CenteredFrame>
  );
}
