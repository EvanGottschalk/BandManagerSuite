import { describe, expect, it } from 'vitest';
import { AI_MONTHLY_TOKEN_BUDGET_PER_BAND } from '@config/ai';
import { BAND_CONTEXT_LABELS } from '@config/ai_prompts';
import { NAV_SECTIONS } from '@config/navigation';
import {
  OFFLINE_ROUTE,
  PWA_ICON_ROUTE,
  PWA_ICON_SIZES,
  SERVICE_WORKER_CACHE,
} from '@config/pwa';
import {
  AI_PREFERENCE_LIMITS,
  AI_TONES,
  EXPORT_FILES,
  NOTIFICATION_EVENTS,
  SETTINGS_TABS,
  TOUR_CHECKLIST,
  TOUR_SECTIONS,
} from '@config/settings';
import { DATA_COPY, NOTIFICATIONS_COPY, TOUR_COPY } from '@config/copy';
import manifest from '@/app/manifest';
import { linkablePages } from '@/lib/ai/pages';
import { serviceWorkerSource } from '@/lib/pwa/serviceWorker';
import {
  accountDeletionPlan,
  bandVoice,
  csvCell,
  deviceLabel,
  effectiveBudget,
  eventsForRole,
  inviteState,
  keepsAnOwner,
  resolveNotify,
  safeNextPath,
  setNotify,
  toCsv,
} from '@/lib/settings';
import { buildBandContext } from '@/server/ai/context';

describe('safeNextPath', () => {
  it('accepts paths on this site', () => {
    expect(safeNextPath('/invite/abc')).toBe('/invite/abc');
    expect(safeNextPath('  /settings?x=1 ')).toBe('/settings?x=1');
  });
  it('rejects anything that could leave the site', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'invite/abc', '', '/a\nb', null, 42]) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
});

describe('members and invites', () => {
  const band = [
    { userId: 'a', role: 'owner' as const },
    { userId: 'b', role: 'member' as const },
  ];
  it('keeps at least one owner', () => {
    expect(keepsAnOwner(band, 'a', 'member')).toBe(false);
    expect(keepsAnOwner(band, 'a', null)).toBe(false);
    expect(keepsAnOwner(band, 'b', 'owner')).toBe(true);
    expect(keepsAnOwner(band, 'b', null)).toBe(true);
    expect(keepsAnOwner([...band, { userId: 'c', role: 'owner' }], 'a', null)).toBe(true);
  });
  it('reads an invite’s state', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const later = new Date('2026-12-20T00:00:00Z');
    const earlier = new Date('2026-12-01T00:00:00Z');
    expect(inviteState({ expiresAt: later, acceptedAt: null, revokedAt: null }, now)).toBe('valid');
    expect(inviteState({ expiresAt: earlier, acceptedAt: null, revokedAt: null }, now)).toBe('expired');
    expect(inviteState({ expiresAt: later, acceptedAt: earlier, revokedAt: null }, now)).toBe('used');
    expect(inviteState({ expiresAt: later, acceptedAt: earlier, revokedAt: earlier }, now)).toBe('revoked');
  });
  it('plans an account deletion', () => {
    const plan = accountDeletionPlan([
      { bandId: 'solo', bandName: 'Solo', role: 'owner', members: 1, owners: 1 },
      { bandId: 'shared', bandName: 'Shared', role: 'owner', members: 3, owners: 1 },
      { bandId: 'coowned', bandName: 'Co', role: 'owner', members: 3, owners: 2 },
      { bandId: 'guest', bandName: 'Guest', role: 'viewer', members: 4, owners: 1 },
    ]);
    expect(plan.deleteBands.map((b) => b.bandId)).toEqual(['solo']);
    expect(plan.blockers.map((b) => b.bandId)).toEqual(['shared']);
  });
});

describe('notification settings', () => {
  it('uses defaults and limits events by role', () => {
    const owner = resolveNotify({}, 'owner');
    expect(Object.keys(owner)).toEqual(NOTIFICATION_EVENTS.map((e) => e.id));
    expect(owner.post_failed).toEqual({ push: true, email: true });
    const viewer = resolveNotify(null, 'viewer');
    expect(Object.keys(viewer)).toEqual(['gig_reminder']);
    expect(eventsForRole('member').map((e) => e.id)).not.toContain('budget_low');
  });
  it('keeps stored choices and ignores junk', () => {
    const prefs = resolveNotify({ post_failed: { push: false, email: 'yes' }, nonsense: { push: true } }, 'member');
    expect(prefs.post_failed).toEqual({ push: false, email: true });
    expect(prefs).not.toHaveProperty('nonsense');
  });
  it('changes one channel of one event', () => {
    const next = setNotify({ gig_reminder: { push: true, email: true } }, 'post_failed', 'email', false);
    expect(next).toEqual({ gig_reminder: { push: true, email: true }, post_failed: { push: true, email: false } });
    expect(setNotify({}, 'nope', 'push', true)).toBeNull();
    expect(setNotify({}, 'post_failed', 'sms', true)).toBeNull();
  });
  it('has copy for every event, and labels devices', () => {
    for (const event of NOTIFICATION_EVENTS) expect(NOTIFICATIONS_COPY.events[event.id]).toBeDefined();
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toBe('Chrome · Android');
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Safari · iOS');
    expect(deviceLabel(null)).toBeNull();
  });
});

describe('AI preferences', () => {
  it('describes the band’s voice', () => {
    const tone = AI_TONES[0]!;
    expect(bandVoice(tone.id, '  No exclamation marks.  ')).toBe(`${tone.label}: ${tone.prompt} No exclamation marks.`);
    expect(bandVoice(null, '')).toBeNull();
    expect(bandVoice('not-a-tone', null)).toBeNull();
  });
  it('adds the voice to prompts only when set', () => {
    const band = {
      name: 'Night Delay',
      tagline: null,
      genres: [],
      location: null,
      formedYear: null,
      influences: null,
      goals: null,
      bioShort: null,
      bioLong: null,
      members: [],
    };
    expect(buildBandContext(band, { includeBios: false })).not.toContain(BAND_CONTEXT_LABELS.voice);
    expect(buildBandContext({ ...band, voice: 'Lowercase only.' }, { includeBios: false })).toContain(`${BAND_CONTEXT_LABELS.voice}: Lowercase only.`);
  });
  it('keeps the budget within range', () => {
    expect(effectiveBudget(null)).toBe(AI_MONTHLY_TOKEN_BUDGET_PER_BAND);
    expect(effectiveBudget(1)).toBe(AI_PREFERENCE_LIMITS.budgetMin);
    expect(effectiveBudget(AI_MONTHLY_TOKEN_BUDGET_PER_BAND * 10)).toBe(AI_MONTHLY_TOKEN_BUDGET_PER_BAND);
    expect(effectiveBudget(1_000_000)).toBe(1_000_000);
  });
});

describe('CSV export', () => {
  it('quotes and defuses formulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('-5 bucks')).toBe("'-5 bucks");
    expect(csvCell(-5)).toBe('-5'); // Numbers stay numbers
    expect(csvCell(null)).toBe('');
    expect(csvCell(new Date('2026-12-14T00:00:00Z'))).toBe('2026-12-14T00:00:00.000Z');
  });
  it('builds a file with a header row', () => {
    const csv = toCsv([{ n: 'A', v: 1 }, { n: 'B\nC', v: null }], [
      { header: 'Name', value: (r) => r.n },
      { header: 'Value', value: (r) => r.v },
    ]);
    expect(csv).toBe('Name,Value\r\nA,1\r\n"B\nC",\r\n');
  });
  it('has copy for every export file', () => {
    for (const file of EXPORT_FILES) expect(DATA_COPY.files[file.id]).toBeDefined();
  });
});

describe('installable app', () => {
  it('lists every icon size, plain and maskable', () => {
    const m = manifest();
    expect(m.start_url).toBeTruthy();
    expect(m.display).toBe('standalone');
    expect(m.icons).toHaveLength(PWA_ICON_SIZES.length * 2);
    expect(m.icons?.every((i) => i.src.startsWith(PWA_ICON_ROUTE))).toBe(true);
    expect(m.icons?.some((i) => i.purpose === 'maskable')).toBe(true);
  });
  it('builds a service worker with the configured cache and offline page', () => {
    const source = serviceWorkerSource();
    expect(source).toContain(SERVICE_WORKER_CACHE);
    expect(source).toContain(OFFLINE_ROUTE);
    // It must at least parse as JavaScript.
    expect(() => new Function(source)).not.toThrow();
  });
});

describe('settings pages and tour', () => {
  it('lets the AI link to every Settings tab', () => {
    const hrefs = linkablePages().map((p) => p.href);
    for (const tab of SETTINGS_TABS) expect(hrefs).toContain(tab.href);
  });
  it('has a tip for every tour section and copy for every checklist item', () => {
    for (const id of TOUR_SECTIONS) {
      expect(NAV_SECTIONS.some((s) => s.id === id)).toBe(true);
      expect(TOUR_COPY.sectionTips[id]).toBeTruthy();
    }
    for (const item of TOUR_CHECKLIST) {
      expect(TOUR_COPY.checklist[item.id]).toBeTruthy();
      expect(Boolean(item.href) || NAV_SECTIONS.some((s) => s.id === item.section)).toBe(true);
    }
  });
});
