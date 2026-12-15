import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SOCIAL_EDITOR_COPY } from '@config/copy';
import { SOCIAL_ROUTE_PREFIX } from '@config/social';
import { ICON_SIZE } from '@config/ui_config';
import { PostEditor } from '@/components/social/PostEditor';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { isPublicAppUrl } from '@/server/social/oauth';
import { getPostDetail, linkOptions, listPickerMedia } from '@/server/social/queries';
import { getStorage } from '@/server/storage';

/** One social post: edit, check, schedule, publish, or log its numbers. */
export default async function SocialPostPage({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const post = await getPostDetail(band.id, postId);
  if (!post) notFound();
  const [mediaOptions, links] = await Promise.all([
    readOnly ? Promise.resolve([]) : listPickerMedia(band.id),
    readOnly ? Promise.resolve({ releases: [], gigs: [] }) : linkOptions(band.id),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <Link href={SOCIAL_ROUTE_PREFIX} className="inline-flex items-center gap-1.5 self-start text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={ICON_SIZE.button} />
        {SOCIAL_EDITOR_COPY.back}
      </Link>
      <PostEditor
        bandId={band.id}
        post={post}
        readOnly={readOnly}
        mediaOptions={mediaOptions}
        links={links}
        storageReady={getStorage() !== null}
        publicUrl={isPublicAppUrl()}
      />
    </div>
  );
}
