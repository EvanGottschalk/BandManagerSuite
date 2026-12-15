import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SOCIAL_PUBLISH } from '@config/social';
import {
  averageBy,
  bestTimes,
  engagementOf,
  engagementRate,
  followerSummary,
  followersByMonth,
  projectFollowers,
  type PostPoint,
} from '@/lib/social/analytics';
import { buildSocialPrompt, normalizeGenerated, type SocialMaterial } from '@/lib/social/generate';
import {
  charCount,
  checkPost,
  composeCaption,
  countHashtags,
  normalizeHashtag,
  postFormat,
  publishProblems,
  socialCreateHref,
  titleFromBody,
  usesTitle,
} from '@/lib/social/posts';
import { moveToDay, parseDay, shiftDay, spreadSlots, weekOf } from '@/lib/social/schedule';
import { decryptSecret, encryptSecret, openJson, sealJson, tokenKey } from '@/server/crypto/tokens';
import { renderSocial } from '@/server/ai/chat/context';
import { checkOAuthState, isPublicAppUrl, mediaLink, newOAuthState, openMediaLink } from '@/server/social/oauth';
import { errorParts, errorText } from '@/server/social/publish';

const KEY = randomBytes(32).toString('base64');
const photo = (id = 'p1') => ({ id, kind: 'photo' as const, sizeBytes: 1000 });
const video = (id = 'v1', sizeBytes = 1000) => ({ id, kind: 'video' as const, sizeBytes });

describe('token encryption', () => {
  const key = tokenKey(KEY)!;

  it('round-trips and uses a fresh IV each time', () => {
    const a = encryptSecret('secret-token', key);
    const b = encryptSecret('secret-token', key);
    expect(a).not.toBe(b);
    expect(a.startsWith('v1.')).toBe(true);
    expect(decryptSecret(a, key)).toBe('secret-token');
  });

  it('rejects tampering, other keys, and junk', () => {
    const sealed = encryptSecret('secret-token', key);
    const parts = sealed.split('.');
    const data = Buffer.from(parts[3]!, 'base64url');
    data[0] = data[0]! ^ 1;
    parts[3] = data.toString('base64url');
    expect(decryptSecret(parts.join('.'), key)).toBeNull();
    expect(decryptSecret(sealed, tokenKey(randomBytes(32).toString('base64'))!)).toBeNull();
    expect(decryptSecret('not-a-token', key)).toBeNull();
    expect(decryptSecret(null, key)).toBeNull();
  });

  it('needs a 32-byte key', () => {
    expect(tokenKey(undefined)).toBeNull();
    expect(tokenKey(randomBytes(16).toString('base64'))).toBeNull();
    expect(() => encryptSecret('x', null)).toThrow();
  });

  it('seals JSON', () => {
    expect(openJson<{ a: number }>(sealJson({ a: 1 }, key), key)).toEqual({ a: 1 });
    expect(openJson('junk', key)).toBeNull();
  });
});

describe('post checks', () => {
  it('works out the format from the media', () => {
    expect(postFormat([])).toBe('text');
    expect(postFormat([photo()])).toBe('photo');
    expect(postFormat([video()])).toBe('video');
    expect(postFormat([photo(), video()])).toBe('carousel');
  });

  it('flags what each platform will not take', () => {
    expect(checkPost({ platform: 'instagram', title: null, body: 'Hi', media: [] }).map((p) => p.code)).toEqual(['needsMedia']);
    expect(checkPost({ platform: 'facebook', title: null, body: '  ', media: [] }).map((p) => p.code)).toEqual(['empty']);
    expect(checkPost({ platform: 'facebook', title: null, body: 'Show tonight', media: [] })).toEqual([]);
    expect(checkPost({ platform: 'youtube', title: null, body: 'New video', media: [photo()] }).map((p) => p.code)).toEqual([
      'format',
      'titleRequired',
    ]);
    expect(checkPost({ platform: 'youtube', title: 'Live at the Roxy', body: 'New video', media: [video()] })).toEqual([]);
    expect(checkPost({ platform: 'facebook', title: null, body: 'x', media: [photo('a'), photo('b')] }).map((p) => p.code)).toContain('format');
    expect(checkPost({ platform: 'tiktok', title: null, body: 'x', media: [photo(), video()] }).map((p) => p.code)).toContain('carouselVideo');
    expect(checkPost({ platform: 'instagram', title: null, body: 'x', media: [photo(), video()] })).toEqual([]);
    expect(checkPost({ platform: 'instagram', title: null, body: 'x', media: [{ id: 'd', kind: 'document' as never, sizeBytes: 1 }] }).map((p) => p.code)).toContain(
      'mediaType',
    );
  });

  it('counts caption limits and hashtags', () => {
    const long = 'a'.repeat(2201);
    expect(checkPost({ platform: 'instagram', title: null, body: long, media: [photo()] })).toEqual([{ code: 'captionTooLong', max: 2200 }]);
    const tags = Array.from({ length: 6 }, (_, i) => `#t${i}`).join(' ');
    expect(checkPost({ platform: 'facebook', title: null, body: tags, media: [] })).toEqual([{ code: 'tooManyHashtags', max: 5 }]);
    expect(charCount('🎸🎸')).toBe(2);
    expect(countHashtags('Out now #newmusic #indie and a#notatag')).toBe(2);
  });

  it('knows when a title shows', () => {
    expect(usesTitle('youtube', 'video')).toBe(true);
    expect(usesTitle('tiktok', 'photo')).toBe(true);
    expect(usesTitle('tiktok', 'video')).toBe(false);
    expect(usesTitle('instagram', 'photo')).toBe(false);
  });

  it('flags TikTok videos too big to upload in one piece', () => {
    const big = video('v', SOCIAL_PUBLISH.tiktokMaxUploadBytes + 1);
    expect(publishProblems({ platform: 'tiktok', title: null, body: 'x', media: [big] })).toHaveLength(1);
    expect(publishProblems({ platform: 'youtube', title: 't', body: 'x', media: [big] })).toEqual([]);
  });

  it('builds captions with hashtags', () => {
    expect(normalizeHashtag('# indie rock!')).toBe('#indierock');
    expect(normalizeHashtag('###')).toBeNull();
    expect(composeCaption('New single Friday', ['indie', '#Indie', 'NewMusic'], 5)).toBe('New single Friday\n\n#indie #NewMusic');
    expect(composeCaption('Already #one #two', ['three', 'four'], 3)).toBe('Already #one #two\n\n#three');
    expect(composeCaption('No tags', [], 5)).toBe('No tags');
  });

  it('makes titles from the first line', () => {
    expect(titleFromBody('\nOut now: Ghost Town #indie\nmore', 100)).toBe('Out now: Ghost Town');
    expect(titleFromBody('abcdefghij', 5)).toBe('abcd…');
  });

  it('links to the generator for a gig or release', () => {
    expect(socialCreateHref('gig', 'g1')).toBe('/promotion/social/create?goal=gig_promo&gig=g1');
    expect(socialCreateHref('release', 'r1')).toBe('/promotion/social/create?goal=release_hype&release=r1');
  });
});

describe('schedule helpers', () => {
  it('spreads posts over days at a local hour', () => {
    const slots = spreadSlots('2026-12-20', 14, 3, 18);
    expect(slots).toHaveLength(3);
    expect(slots.map((d) => d.getHours())).toEqual([18, 18, 18]);
    const days = slots.map((d) => Math.round((d.getTime() - slots[0]!.getTime()) / 86_400_000));
    expect(days).toEqual([0, 7, 13]);
    expect(spreadSlots('2026-12-20', 10, 1, 9)).toHaveLength(1);
    expect(spreadSlots('bad', 10, 2, 9)).toEqual([]);
  });

  it('moves a moment to another day, keeping the time', () => {
    const at = new Date(2026, 11, 20, 18, 30);
    const moved = moveToDay(at, '2026-12-24')!;
    expect([moved.getFullYear(), moved.getMonth(), moved.getDate(), moved.getHours(), moved.getMinutes()]).toEqual([2026, 11, 24, 18, 30]);
  });

  it('does week and day math', () => {
    expect(weekOf('2026-12-17', 1)[0]).toBe('2026-12-14'); // Thursday → Monday
    expect(weekOf('2026-12-17', 0)[0]).toBe('2026-12-13'); // → Sunday
    expect(weekOf('2026-12-17', 1)).toHaveLength(7);
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(parseDay('2026-02-30', 'x')).toBe('x');
    expect(parseDay('2026-02-28', 'x')).toBe('2026-02-28');
    expect(parseDay(null, 'x')).toBe('x');
  });
});

describe('analytics', () => {
  const point = (id: string, postedAt: string, engagement: number, extra: Partial<PostPoint> = {}): PostPoint => ({
    id,
    platform: 'instagram',
    format: 'photo',
    goal: null,
    postedAt,
    views: null,
    engagement,
    measured: true,
    ...extra,
  });

  it('adds up engagement', () => {
    expect(engagementOf({ views: 100, likes: 10, comments: 2, shares: null, saves: 1 })).toBe(13);
    expect(engagementOf(null)).toBe(0);
    expect(engagementRate(13, 100)).toBeCloseTo(13);
    expect(engagementRate(13, null)).toBeNull();
  });

  it('averages measured posts, best first', () => {
    const points = [
      point('a', '2026-12-01T18:00:00Z', 10, { format: 'video' }),
      point('b', '2026-12-02T18:00:00Z', 30, { format: 'video' }),
      point('c', '2026-12-03T18:00:00Z', 5),
      point('d', '2026-12-04T18:00:00Z', 999, { measured: false }),
    ];
    expect(averageBy(points, (p) => p.format)).toEqual([
      { key: 'video', posts: 2, total: 40, avg: 20 },
      { key: 'photo', posts: 1, total: 5, avg: 5 },
    ]);
  });

  it('finds the best days and times', () => {
    const points = [point('a', '2026-12-13T19:00:00Z', 50), point('b', '2026-12-14T08:00:00Z', 10)];
    const utc = (iso: string) => {
      const d = new Date(iso);
      return { weekday: d.getUTCDay(), hour: d.getUTCHours() };
    };
    const times = bestTimes(points, utc);
    expect(times.weekdays[0]).toMatchObject({ key: '0', avg: 50 }); // Sunday
    expect(times.blocks.map((b) => b.key)).toEqual(['evening', 'morning']);
    expect(times.measured).toBe(2);
  });

  it('summarizes and charts followers', () => {
    const f = [
      { platform: 'instagram', date: '2026-10-01', followers: 100 },
      { platform: 'instagram', date: '2026-11-15', followers: 150 },
      { platform: 'instagram', date: '2026-12-10', followers: 180 },
      { platform: 'tiktok', date: '2026-12-01', followers: 40 },
    ];
    expect(followerSummary(f, '2026-11-20')).toEqual([
      { platform: 'instagram', latest: 180, latestDate: '2026-12-10', change: 30 },
      { platform: 'tiktok', latest: 40, latestDate: '2026-12-01', change: null },
    ]);
    const rows = followersByMonth(f, ['2026-09', '2026-10', '2026-11', '2026-12'], ['instagram', 'tiktok']);
    expect(rows[0]).toEqual({ month: '2026-09' }); // A gap, not zero
    expect(rows[1]).toEqual({ month: '2026-10', instagram: 100 });
    expect(rows[3]).toEqual({ month: '2026-12', instagram: 180, tiktok: 40 });
  });

  it('projects a straight-line trend', () => {
    const f = Array.from({ length: 5 }, (_, i) => ({ platform: 'instagram', date: shiftDay('2026-11-01', i * 7), followers: 100 + i * 70 }));
    const p = projectFollowers(f, 90, 70, 14)!;
    expect(p.current).toBe(380);
    expect(p.perWeek).toBe(70);
    expect(p.projected).toBe(380 + 700);
    expect(projectFollowers(f.slice(0, 2), 90, 70, 14)).toBeNull(); // Only a week of history
    expect(projectFollowers([], 90, 70, 14)).toBeNull();
  });
});

describe('post generator', () => {
  const material: SocialMaterial = {
    bandContext: '## Band\nThe Static Hearts',
    links: ['Spotify https://open.spotify.com/artist/x'],
    epkUrl: null,
    goal: { id: 'gig_promo', label: 'Gig promo' },
    tone: 'Warm',
    release: null,
    gig: { date: '2026-12-31', name: 'The Roxy', place: 'Los Angeles', doors: '20:00', ticketPrice: '$15' },
    notes: 'Thank the openers',
    platforms: [
      { id: 'instagram', count: 1 },
      { id: 'youtube', count: 1 },
    ],
    media: [
      { id: 'img1', kind: 'photo', fileName: 'live.jpg', caption: 'Live shot', tags: ['live'] },
      { id: 'vid1', kind: 'video', fileName: 'clip.mp4', caption: null, tags: [] },
    ],
    recent: [],
    music: { months: 6, streams: 1200, topTracks: ['Ghost Town'] },
    today: '2026-12-14',
  };

  it('puts the facts in the prompt', () => {
    const prompt = buildSocialPrompt(material);
    for (const text of ['The Static Hearts', 'The Roxy', 'Thank the openers', 'img1', 'vid1', 'Ghost Town']) expect(prompt).toContain(text);
  });

  it('keeps only what was asked for, within platform rules', () => {
    const posts = normalizeGenerated(
      {
        posts: [
          { platform: 'instagram', title: 'ignored', caption: 'NYE at the Roxy!', hashtags: ['nye', 'live'], mediaIds: ['img1', 'nope'], mediaNote: '' },
          { platform: 'instagram', title: '', caption: 'Second one', hashtags: [], mediaIds: [], mediaNote: '' },
          { platform: 'youtube', title: '', caption: 'Rehearsal clip for NYE\nmore', hashtags: [], mediaIds: ['img1', 'vid1'], mediaNote: 'Film soundcheck' },
          { platform: 'tiktok', title: '', caption: 'Not asked for', hashtags: [], mediaIds: [], mediaNote: '' },
        ],
      },
      material,
    );
    expect(posts).toHaveLength(2);
    expect(posts[0]).toEqual({ platform: 'instagram', title: null, body: 'NYE at the Roxy!\n\n#nye #live', mediaIds: ['img1'], mediaNote: null });
    expect(posts[1]).toMatchObject({ platform: 'youtube', title: 'Rehearsal clip for NYE', mediaIds: ['vid1'], mediaNote: 'Film soundcheck' });
    expect(normalizeGenerated('junk', material)).toEqual([]);
  });
});

describe('oauth state and media links', () => {
  const saved = { key: process.env.TOKEN_ENCRYPTION_KEY, url: process.env.APP_PUBLIC_URL };
  beforeAll(() => {
    process.env.TOKEN_ENCRYPTION_KEY = KEY;
    process.env.APP_PUBLIC_URL = 'https://bands.example.com';
  });
  afterAll(() => {
    process.env.TOKEN_ENCRYPTION_KEY = saved.key;
    process.env.APP_PUBLIC_URL = saved.url;
  });

  it('checks the state, platform, user, and expiry', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const { state, cookie } = newOAuthState('instagram', 'band1', 'user1', 600, now);
    expect(checkOAuthState(cookie, 'instagram', state, 'user1', now)).toMatchObject({ bandId: 'band1', platform: 'instagram' });
    expect(checkOAuthState(cookie, 'tiktok', state, 'user1', now)).toBeNull();
    expect(checkOAuthState(cookie, 'instagram', 'other', 'user1', now)).toBeNull();
    expect(checkOAuthState(cookie, 'instagram', state, 'user2', now)).toBeNull();
    expect(checkOAuthState(cookie, 'instagram', state, 'user1', new Date(now.getTime() + 601_000))).toBeNull();
    expect(checkOAuthState(undefined, 'instagram', state, 'user1', now)).toBeNull();
  });

  it('signs media links that expire', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const link = mediaLink('bands/b/media/a.jpg', 'image/jpeg', 'live shot.jpg', now);
    expect(link.startsWith('https://bands.example.com/api/social/media/')).toBe(true);
    expect(link.endsWith('/live%20shot.jpg')).toBe(true);
    const token = link.split('/').at(-2)!;
    expect(openMediaLink(token, now)).toEqual({ storageKey: 'bands/b/media/a.jpg', contentType: 'image/jpeg' });
    expect(openMediaLink(token, new Date(now.getTime() + 7 * 3600_000))).toBeNull();
    expect(openMediaLink('junk', now)).toBeNull();
  });

  it('knows whether the app is on a public https address', () => {
    expect(isPublicAppUrl('https://bands.example.com')).toBe(true);
    expect(isPublicAppUrl('http://bands.example.com')).toBe(false);
    expect(isPublicAppUrl('https://localhost:18000')).toBe(false);
  });
});

describe('publish errors and chat context', () => {
  it('stores errors as "code: detail"', () => {
    expect(errorText('rejected', 'Bad media')).toBe('rejected: Bad media');
    expect(errorParts('rejected: Bad media: really')).toEqual({ code: 'rejected', detail: 'Bad media: really' });
    expect(errorParts('auth')).toEqual({ code: 'auth', detail: null });
    expect(errorParts(null)).toBeNull();
  });

  it('renders the social section', () => {
    const empty = renderSocial({
      connections: [],
      followers: [],
      drafts: 0,
      scheduled: 0,
      failed: 0,
      postedRecently: 0,
      recentDays: 30,
      upcoming: [],
      engagement: [],
      engagementDays: 90,
    });
    expect(empty).toContain('No social posts');
    const text = renderSocial({
      connections: [{ platform: 'instagram', account: '@static', needsReconnect: true }],
      followers: [{ platform: 'instagram', latest: 1200, change: 40, date: '2026-12-13' }],
      drafts: 3,
      scheduled: 2,
      failed: 1,
      postedRecently: 5,
      recentDays: 30,
      upcoming: [{ platform: 'instagram', at: '2026-12-20T18:00', status: 'scheduled', text: 'NYE!' }],
      engagement: [{ platform: 'instagram', posts: 5, avg: 87 }],
      engagementDays: 90,
    });
    for (const s of ['@static', 'needs reconnecting', '1200 (+40)', '3 drafts', 'NYE!', 'instagram 87 (5)']) expect(text).toContain(s);
  });
});
