import { SOCIAL_TIME_BLOCKS, type SocialFormat } from '@config/social';

// Social analytics: engagement, follower growth and a simple trend projection, best times to
// post, and what kinds of posts do best. Pure.

export type MetricValues = {
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

/** Likes + comments + shares + saves (what's known). */
export function engagementOf(m: MetricValues | null): number {
  if (!m) return 0;
  return (m.likes ?? 0) + (m.comments ?? 0) + (m.shares ?? 0) + (m.saves ?? 0);
}

/** Engagement per view, as a percentage (null without views). */
export function engagementRate(engagement: number, views: number | null): number | null {
  return views && views > 0 ? (engagement / views) * 100 : null;
}

/** A published post with its latest numbers. */
export type PostPoint = {
  id: string;
  platform: string;
  format: SocialFormat;
  goal: string | null;
  postedAt: string; // ISO moment
  views: number | null;
  engagement: number;
  measured: boolean; // Has any numbers yet
};

export type Average = { key: string; posts: number; total: number; avg: number };

/** Average engagement per post, grouped (measured posts only), best first. */
export function averageBy(points: readonly PostPoint[], keyOf: (p: PostPoint) => string | null): Average[] {
  const groups = new Map<string, { posts: number; total: number }>();
  for (const p of points) {
    const key = keyOf(p);
    if (!p.measured || key === null) continue;
    const g = groups.get(key) ?? { posts: 0, total: 0 };
    g.posts += 1;
    g.total += p.engagement;
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({ key, posts: g.posts, total: g.total, avg: g.total / g.posts }))
    .sort((a, b) => b.avg - a.avg || b.posts - a.posts);
}

/** Which time block an hour falls in. */
export function timeBlockOf(hour: number): string {
  return SOCIAL_TIME_BLOCKS.find((b) => hour >= b.from && hour < b.to)?.id ?? SOCIAL_TIME_BLOCKS[0]!.id;
}

/**
 * Average engagement by weekday (0 = Sunday) and by time of day. `localTime` turns a post's
 * moment into the viewer's weekday and hour (the browser's time zone; tests pass UTC).
 */
export function bestTimes(points: readonly PostPoint[], localTime: (iso: string) => { weekday: number; hour: number }) {
  const at = new Map(points.map((p) => [p.id, localTime(p.postedAt)]));
  return {
    weekdays: averageBy(points, (p) => String(at.get(p.id)!.weekday)),
    blocks: averageBy(points, (p) => timeBlockOf(at.get(p.id)!.hour)),
    measured: points.filter((p) => p.measured).length,
  };
}

// --- Followers ---------------------------------------------------------------------------

export type FollowerPoint = { platform: string; date: string; followers: number }; // date: YYYY-MM-DD

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (day: string) => Math.round(new Date(`${day}T00:00:00Z`).getTime() / DAY_MS);
const dayFromNumber = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

function byPlatform(points: readonly FollowerPoint[]): Map<string, FollowerPoint[]> {
  const map = new Map<string, FollowerPoint[]>();
  for (const p of points) map.set(p.platform, [...(map.get(p.platform) ?? []), p]);
  for (const list of map.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return map;
}

export type FollowerSummary = { platform: string; latest: number; latestDate: string; change: number | null };

/** Latest followers per platform, and the change since `since` (null when there's no earlier number). */
export function followerSummary(points: readonly FollowerPoint[], since: string): FollowerSummary[] {
  return [...byPlatform(points).entries()].map(([platform, list]) => {
    const last = list[list.length - 1]!;
    const before = [...list].reverse().find((p) => p.date <= since) ?? list.find((p) => p.date > since && p.date < last.date);
    return { platform, latest: last.followers, latestDate: last.date, change: before ? last.followers - before.followers : null };
  });
}

/**
 * Followers at the end of each month, one key per platform. Carried forward from the last known
 * number; months before a platform's first number are left out (a gap, not a zero).
 */
export function followersByMonth(points: readonly FollowerPoint[], months: readonly string[], platforms: readonly string[]) {
  const grouped = byPlatform(points);
  return months.map((month) => {
    const row: { month: string } & Record<string, number | string> = { month };
    for (const platform of platforms) {
      const list = grouped.get(platform) ?? [];
      const last = [...list].reverse().find((p) => p.date.slice(0, 7) <= month);
      if (last) row[platform] = last.followers;
    }
    return row;
  });
}

export type Projection = { current: number; projected: number; perWeek: number; date: string };

/**
 * "At this pace": a straight line fitted to the last `windowDays` of numbers, carried `aheadDays`
 * past the latest one. Null without at least two numbers `minSpanDays` apart.
 */
export function projectFollowers(
  points: readonly FollowerPoint[],
  windowDays: number,
  aheadDays: number,
  minSpanDays: number,
): Projection | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const lastDay = dayNumber(sorted[sorted.length - 1]!.date);
  const recent = sorted.filter((p) => dayNumber(p.date) >= lastDay - windowDays);
  if (recent.length < 2) return null;
  const xs = recent.map((p) => dayNumber(p.date));
  if (lastDay - xs[0]! < minSpanDays) return null;
  const ys = recent.map((p) => p.followers);
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  const current = ys[n - 1]!;
  return {
    current,
    projected: Math.max(0, Math.round(current + slope * aheadDays)),
    perWeek: Math.round(slope * 7),
    date: dayFromNumber(lastDay + aheadDays),
  };
}

/** Engagement on posts published each month, one key per platform. */
export function engagementByMonth(points: readonly PostPoint[], months: readonly string[]) {
  const rows = months.map((month) => ({ month }) as { month: string } & Record<string, number | string>);
  const index = new Map(months.map((m, i) => [m, i]));
  for (const p of points) {
    const i = index.get(p.postedAt.slice(0, 7));
    if (i === undefined) continue;
    const row = rows[i]!;
    row[p.platform] = Number(row[p.platform] ?? 0) + p.engagement;
  }
  return rows;
}
