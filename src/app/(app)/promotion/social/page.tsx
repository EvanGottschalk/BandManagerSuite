import { SOCIAL_POST_VIEWS, SOCIAL_POSTS_PARAMS, type SocialPostViewId } from '@config/social';
import { PostsView } from '@/components/social/PostsView';
import { isSocialPlatform } from '@/lib/social/posts';
import { roleAtLeast } from '@/server/auth/access';
import { getBandContext } from '@/server/auth/session';
import { listPosts } from '@/server/social/queries';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const MAX_PAGES = 20;

/** Social Media Promotion → Posts (the approval queue and everything else). */
export default async function SocialPostsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { band, activeMembership } = await getBandContext();
  const readOnly = !roleAtLeast(activeMembership.role, 'member');
  const viewParam = one(params[SOCIAL_POSTS_PARAMS.view]);
  const platformParam = one(params[SOCIAL_POSTS_PARAMS.platform]) ?? '';
  const batch = one(params[SOCIAL_POSTS_PARAMS.batch]) || null;
  const more = Math.min(MAX_PAGES, Math.max(1, Number(one(params[SOCIAL_POSTS_PARAMS.more])) || 1));
  const platform = isSocialPlatform(platformParam) ? platformParam : null;

  // Default view: drafts waiting for review first, else what's coming up.
  const explicit = SOCIAL_POST_VIEWS.find((v) => v.id === viewParam)?.id;
  let view: SocialPostViewId = explicit ?? 'upcoming';
  let data = await listPosts(band.id, { view, platform, batch, more });
  if (!explicit && !batch && data.counts.review > 0) {
    view = 'review';
    data = await listPosts(band.id, { view, platform, batch, more });
  }

  return (
    <PostsView
      bandId={band.id}
      readOnly={readOnly}
      rows={data.rows}
      total={data.total}
      counts={data.counts}
      view={view}
      platform={platform}
      batch={batch}
      more={more}
      now={new Date().toISOString()}
    />
  );
}
